import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { canAutoReply, isAutomatedChannel } from '../lib/statuses'
import {
  profileToRow,
  rateToRow,
  rowToDay,
  rowToDeal,
  rowToLog,
  rowToMessage,
  rowToProfile,
  rowToRate,
  supabase,
} from '../lib/supabase'
import type {
  AiMode,
  AvailabilityDay,
  BrandDeal,
  BusinessProfile,
  ChatMessage,
  ContactChannel,
  DealStatus,
  DealStatusLogEntry,
  RateCard,
} from '../data/types'

export interface NewDealInput {
  brandName: string
  contactChannel: ContactChannel
  status: DealStatus
  firstNote?: string
}

interface AppData {
  profile: BusinessProfile
  deals: BrandDeal[]
  rates: RateCard[]
  days: AvailabilityDay[]
  messages: ChatMessage[]
  statusLog: DealStatusLogEntry[]

  saveProfile: (next: BusinessProfile) => void
  setDealStatus: (dealId: string, next: DealStatus) => void
  setDealOffers: (dealId: string, ourOffer: number, brandCounterOffer: number) => void
  resumeAi: (dealId: string) => void
  addDeal: (input: NewDealInput) => string
  addManualMessage: (dealId: string, text: string) => void
  toggleRateActive: (rateId: string) => void
  addRate: (rate: Omit<RateCard, 'id'>) => void
  updateRate: (rateId: string, rate: Omit<RateCard, 'id'>) => void
  deleteRate: (rateId: string) => void
  toggleDay: (date: string) => void
}

const AppDataContext = createContext<AppData | null>(null)

const nowIso = () => new Date().toISOString()

/** Mirrors the DB constraint `ai_mode_matches_channel`. */
function aiModeFor(channel: ContactChannel): AiMode {
  if (canAutoReply(channel)) return 'auto'
  if (isAutomatedChannel(channel)) return 'paused_for_human'
  return 'manual_only'
}

/** Insert or replace by id, keeping the list order stable. */
function upsert<T extends { id: string }>(list: T[], item: T): T[] {
  const i = list.findIndex((x) => x.id === item.id)
  if (i === -1) return [...list, item]
  const next = list.slice()
  next[i] = item
  return next
}

const bySentAt = (a: ChatMessage, b: ChatMessage) => a.sentAt.localeCompare(b.sentAt)

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [writeError, setWriteError] = useState<string | null>(null)

  const businessId = useRef<string>('')
  const [profile, setProfile] = useState<BusinessProfile>({
    displayName: '',
    bio: '',
    replyToneSop: '',
    nicheCategory: '',
  })
  const [deals, setDeals] = useState<BrandDeal[]>([])
  const [rates, setRates] = useState<RateCard[]>([])
  const [days, setDays] = useState<AvailabilityDay[]>([])
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [statusLog, setStatusLog] = useState<DealStatusLogEntry[]>([])

  // Latest state for rollbacks, so callbacks can stay stable.
  const snap = useRef({ profile, deals, rates, days, messages, statusLog })
  snap.current = { profile, deals, rates, days, messages, statusLog }

  /* ---------- initial load ---------- */
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const [p, d, r, a, m, l] = await Promise.all([
        supabase.from('business_profile').select('*').limit(1).maybeSingle(),
        supabase.from('brand_deals').select('*'),
        supabase.from('rate_card').select('*').order('created_at'),
        supabase.from('availability').select('*').order('date'),
        supabase.from('chat_history').select('*').order('sent_at'),
        supabase.from('deal_status_log').select('*').order('changed_at'),
      ])
      if (cancelled) return
      const err = [p, d, r, a, m, l].find((x) => x.error)?.error
      if (err) {
        setLoadError(err.message)
        return
      }
      if (!p.data) {
        setLoadError('business_profile kosong. Jalankan supabase/schema.sql dulu.')
        return
      }
      businessId.current = String(p.data.id)
      setProfile(rowToProfile(p.data))
      setDeals((d.data ?? []).map(rowToDeal))
      setRates((r.data ?? []).map(rowToRate))
      setDays((a.data ?? []).map(rowToDay))
      setMessages((m.data ?? []).map(rowToMessage))
      setStatusLog((l.data ?? []).map(rowToLog))
      setLoaded(true)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  /* ---------- realtime: n8n writes deals and messages from outside ---------- */
  useEffect(() => {
    if (!loaded) return
    const channel = supabase
      .channel('influenceos-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'brand_deals' }, (e) => {
        if (e.eventType === 'DELETE') {
          const id = String((e.old as { id?: string }).id ?? '')
          setDeals((prev) => prev.filter((x) => x.id !== id))
          return
        }
        setDeals((prev) => upsert(prev, rowToDeal(e.new)))
        // The status-log trigger fires on the same write; pick up its row.
        void supabase
          .from('deal_status_log')
          .select('*')
          .eq('deal_id', String(e.new.id))
          .order('changed_at')
          .then(({ data }) => {
            if (!data) return
            setStatusLog((prev) => data.map(rowToLog).reduce(upsert, prev))
          })
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_history' }, (e) => {
        if (e.eventType === 'DELETE') {
          const id = String((e.old as { id?: string }).id ?? '')
          setMessages((prev) => prev.filter((x) => x.id !== id))
          return
        }
        setMessages((prev) => upsert(prev, rowToMessage(e.new)).sort(bySentAt))
      })
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [loaded])

  /**
   * Optimistic write: the UI updates first, the DB write follows, and a failed
   * write puts the previous state back and shows the error.
   */
  const write = useCallback(
    async (rollback: () => void, request: PromiseLike<{ error: { message: string } | null }>) => {
      const { error } = await request
      if (error) {
        rollback()
        setWriteError(error.message)
      }
    },
    [],
  )

  const saveProfile = useCallback(
    (next: BusinessProfile) => {
      const prev = snap.current.profile
      setProfile(next)
      void write(
        () => setProfile(prev),
        supabase
          .from('business_profile')
          .update({ ...profileToRow(next), updated_at: nowIso() })
          .eq('id', businessId.current),
      )
    },
    [write],
  )

  const patchDeal = useCallback(
    (dealId: string, local: Partial<BrandDeal>, row: Record<string, unknown>) => {
      const prev = snap.current.deals
      setDeals((list) => list.map((d) => (d.id === dealId ? { ...d, ...local } : d)))
      void write(() => setDeals(prev), supabase.from('brand_deals').update(row).eq('id', dealId))
    },
    [write],
  )

  /** deal_status_log is written by the DB trigger; realtime brings it back. */
  const setDealStatus = useCallback(
    (dealId: string, next: DealStatus) => {
      const current = snap.current.deals.find((d) => d.id === dealId)
      if (!current || current.status === next) return
      patchDeal(dealId, { status: next }, { status: next })
    },
    [patchDeal],
  )

  const setDealOffers = useCallback(
    (dealId: string, ourOffer: number, brandCounterOffer: number) =>
      patchDeal(
        dealId,
        { ourOffer, brandCounterOffer },
        { our_offer: ourOffer, brand_counter_offer: brandCounterOffer },
      ),
    [patchDeal],
  )

  const resumeAi = useCallback(
    (dealId: string) =>
      patchDeal(
        dealId,
        { aiMode: 'auto', pauseReason: undefined },
        { ai_mode: 'auto', pause_reason: null },
      ),
    [patchDeal],
  )

  /**
   * Manually logging a deal the manager already has going. aiMode follows the
   * channel (see aiModeFor). leadScore starts at 0 and renders as "—".
   * The id is generated here so the caller can navigate to it right away.
   */
  const addDeal = useCallback(
    (input: NewDealInput) => {
      const id = crypto.randomUUID()
      const at = nowIso()
      const deal: BrandDeal = {
        id,
        brandName: input.brandName.trim(),
        contactChannel: input.contactChannel,
        status: input.status,
        leadScore: 0,
        proposedBudget: 0,
        ourOffer: 0,
        brandCounterOffer: 0,
        aiMode: aiModeFor(input.contactChannel),
        lastContactAt: at,
      }
      const note = input.firstNote?.trim()
      const prevDeals = snap.current.deals
      const prevMessages = snap.current.messages

      setDeals((list) => [...list, deal])
      void (async () => {
        const { error } = await supabase.from('brand_deals').insert({
          id,
          business_id: businessId.current,
          brand_name: deal.brandName,
          contact_channel: deal.contactChannel,
          status: deal.status,
          ai_mode: deal.aiMode,
          last_contact_at: at,
        })
        if (error) {
          setDeals(prevDeals)
          setWriteError(error.message)
          return
        }
        if (note) {
          const msgId = crypto.randomUUID()
          setMessages((list) => [
            ...list,
            { id: msgId, dealId: id, sender: 'manager', source: 'manual', sentAt: at, messageText: note },
          ])
          await write(
            () => setMessages(prevMessages),
            supabase.from('chat_history').insert({
              id: msgId,
              deal_id: id,
              sender: 'manager',
              source: 'manual',
              message_text: note,
            }),
          )
        }
      })()
      return id
    },
    [write],
  )

  const addManualMessage = useCallback(
    (dealId: string, text: string) => {
      const trimmed = text.trim()
      if (!trimmed) return
      const id = crypto.randomUUID()
      const at = nowIso()
      const prevMessages = snap.current.messages
      setMessages((list) => [
        ...list,
        { id, dealId, sender: 'manager', source: 'manual', sentAt: at, messageText: trimmed },
      ])
      void write(
        () => setMessages(prevMessages),
        supabase.from('chat_history').insert({
          id,
          deal_id: dealId,
          sender: 'manager',
          source: 'manual',
          message_text: trimmed,
        }),
      )
      patchDeal(dealId, { lastContactAt: at }, { last_contact_at: at })
    },
    [write, patchDeal],
  )

  const toggleRateActive = useCallback(
    (rateId: string) => {
      const rate = snap.current.rates.find((r) => r.id === rateId)
      if (!rate) return
      const prev = snap.current.rates
      setRates((list) => list.map((r) => (r.id === rateId ? { ...r, isActive: !r.isActive } : r)))
      void write(
        () => setRates(prev),
        supabase.from('rate_card').update({ is_active: !rate.isActive }).eq('id', rateId),
      )
    },
    [write],
  )

  const addRate = useCallback(
    (rate: Omit<RateCard, 'id'>) => {
      const id = crypto.randomUUID()
      const prev = snap.current.rates
      setRates((list) => [...list, { ...rate, id }])
      void write(
        () => setRates(prev),
        supabase
          .from('rate_card')
          .insert({ id, business_id: businessId.current, ...rateToRow(rate) }),
      )
    },
    [write],
  )

  const updateRate = useCallback(
    (rateId: string, rate: Omit<RateCard, 'id'>) => {
      const prev = snap.current.rates
      setRates((list) => list.map((r) => (r.id === rateId ? { ...rate, id: rateId } : r)))
      void write(
        () => setRates(prev),
        supabase.from('rate_card').update(rateToRow(rate)).eq('id', rateId),
      )
    },
    [write],
  )

  const deleteRate = useCallback(
    (rateId: string) => {
      const prev = snap.current.rates
      setRates((list) => list.filter((r) => r.id !== rateId))
      void write(() => setRates(prev), supabase.from('rate_card').delete().eq('id', rateId))
    },
    [write],
  )

  /** Days absent from the list are available by default, so a first click marks one off. */
  const toggleDay = useCallback(
    (date: string) => {
      const prev = snap.current.days
      const existing = prev.find((d) => d.date === date)
      if (!existing) {
        const id = crypto.randomUUID()
        setDays((list) => [...list, { id, date, isAvailable: false, note: '' }])
        void write(
          () => setDays(prev),
          supabase
            .from('availability')
            .insert({ id, business_id: businessId.current, date, is_available: false }),
        )
        return
      }
      setDays((list) =>
        list.map((d) => (d.date === date ? { ...d, isAvailable: !d.isAvailable } : d)),
      )
      void write(
        () => setDays(prev),
        supabase
          .from('availability')
          .update({ is_available: !existing.isAvailable })
          .eq('id', existing.id),
      )
    },
    [write],
  )

  const value = useMemo<AppData>(
    () => ({
      profile,
      deals,
      rates,
      days,
      messages,
      statusLog,
      saveProfile,
      setDealStatus,
      setDealOffers,
      resumeAi,
      addDeal,
      addManualMessage,
      toggleRateActive,
      addRate,
      updateRate,
      deleteRate,
      toggleDay,
    }),
    [
      profile,
      deals,
      rates,
      days,
      messages,
      statusLog,
      saveProfile,
      setDealStatus,
      setDealOffers,
      resumeAi,
      addDeal,
      addManualMessage,
      toggleRateActive,
      addRate,
      updateRate,
      deleteRate,
      toggleDay,
    ],
  )

  if (loadError) {
    return (
      <div className="grid min-h-screen place-items-center bg-background p-6 text-sm">
        <div className="max-w-md rounded-lg border border-danger/40 p-4">
          <p className="font-medium text-danger">Gagal memuat data dari Supabase</p>
          <p className="mt-1 text-muted">{loadError}</p>
        </div>
      </div>
    )
  }

  if (!loaded) {
    return (
      <div className="grid min-h-screen place-items-center bg-background text-sm text-muted">
        Memuat data…
      </div>
    )
  }

  return (
    <AppDataContext.Provider value={value}>
      {children}
      {writeError && (
        <div
          className="fixed right-4 bottom-4 z-50 max-w-sm rounded-lg border border-danger/40 bg-background p-3 text-xs shadow-lg"
          role="alert"
        >
          <p className="font-medium text-danger">Perubahan gagal disimpan, dibatalkan.</p>
          <p className="mt-1 text-muted">{writeError}</p>
          <button
            className="mt-2 text-foreground underline"
            onClick={() => setWriteError(null)}
            type="button"
          >
            Tutup
          </button>
        </div>
      )}
    </AppDataContext.Provider>
  )
}

export function useAppData(): AppData {
  const ctx = useContext(AppDataContext)
  if (!ctx) throw new Error('useAppData must be used inside AppDataProvider')
  return ctx
}
