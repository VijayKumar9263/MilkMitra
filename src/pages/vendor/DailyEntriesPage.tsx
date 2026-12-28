import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  addDays,
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  format,
  getDay,
  parseISO,
  startOfMonth,
  subDays,
  subMonths,
} from 'date-fns';
import {
  CalendarCheck,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  IndianRupee,
  MessageSquareText,
  Milk,
  Minus,
  Moon,
  PauseCircle,
  Plus,
  Search,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { CowMilkingLoader } from '@/components/ui/CowMilkingLoader';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { listCustomerRateHistory, listCustomers } from '@/services/customerService';
import {
  listCustomerEntriesInRange,
  saveMilkEntriesBatch,
  type BatchMilkEntryInput,
} from '@/services/entryService';
import { resolveEffectiveRatePaise } from '@/utils/billingEngine';
import { formatDisplayDate, getTodayISO } from '@/utils/dates';
import {
  calculateEntryAmountPaise,
  formatINR,
  formatLitres,
  formatLitresNumber,
  litresToMl,
} from '@/utils/money';
import type {
  Customer,
  CustomerEntryMode,
  CustomerMilkSubscription,
  CustomerRateHistory,
  MilkEntry,
} from '@/types';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const LESS_REASONS = [
  'Less milk needed today',
  'Half quantity requested',
  'Family member away',
  'Leftover milk at home',
];

const ZERO_REASONS = [
  'Out of station',
  'Delivery paused / Hold',
  'House locked',
  'Not needed today',
];

const EXTRA_REASONS = [
  'Guests at home',
  'Festival / Puja',
  'Making sweets / curd',
  'Extra order requested',
];

const HOLD_REASONS = [
  'Out of station',
  'Family travel',
  'Temporary pause',
  'Not needed for few days',
];

export const DailyEntriesPage: React.FC = () => {
  const { vendorProfile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [selectedMonth, setSelectedMonth] = useState(() => getTodayISO().slice(0, 7));
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [selectedMilkTypeId, setSelectedMilkTypeId] = useState('');
  const [monthEntries, setMonthEntries] = useState<MilkEntry[]>([]);
  const [rateHistory, setRateHistory] = useState<CustomerRateHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [entriesLoading, setEntriesLoading] = useState(false);
  const [savingBatch, setSavingBatch] = useState(false);

  // Customer Switcher Bottom Sheet (search input closed by default until user taps Search icon)
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearchOpen, setPickerSearchOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');

  // Edit Single Date Modal
  const [editingDate, setEditingDate] = useState<string | null>(null);
  const [dayQtyInput, setDayQtyInput] = useState('');
  const [nightQtyInput, setNightQtyInput] = useState('');
  const [reasonInput, setReasonInput] = useState('');
  const [savingDate, setSavingDate] = useState(false);

  // Hold Delivery Date-Range Modal
  const [holdOpen, setHoldOpen] = useState(false);
  const [holdFrom, setHoldFrom] = useState(getTodayISO());
  const [holdTo, setHoldTo] = useState(() => format(addDays(new Date(), 3), 'yyyy-MM-dd'));
  const [holdReason, setHoldReason] = useState('Out of station');
  const [savingHold, setSavingHold] = useState(false);

  // Bulk Date-Range Entry Modal (fill 2-4 past days or full month at once)
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkFrom, setBulkFrom] = useState(() => format(subDays(new Date(), 3), 'yyyy-MM-dd'));
  const [bulkTo, setBulkTo] = useState(getTodayISO());
  const [bulkDayQty, setBulkDayQty] = useState('');
  const [bulkNightQty, setBulkNightQty] = useState('');
  const [bulkNote, setBulkNote] = useState('');
  const [savingBulk, setSavingBulk] = useState(false);

  const monthStartStr = `${selectedMonth}-01`;
  const monthStartDate = useMemo(() => parseISO(monthStartStr), [monthStartStr]);
  const monthEndDate = useMemo(() => endOfMonth(monthStartDate), [monthStartDate]);
  const monthEndStr = useMemo(() => format(monthEndDate, 'yyyy-MM-dd'), [monthEndDate]);
  const monthTitle = useMemo(() => format(monthStartDate, 'MMMM yyyy'), [monthStartDate]);
  const todayISO = getTodayISO();

  useEffect(() => {
    if (!vendorProfile) return;
    let cancelled = false;
    setLoading(true);

    Promise.all([
      listCustomers(vendorProfile.id, true),
      listCustomerRateHistory(vendorProfile.id),
    ])
      .then(([custs, rates]) => {
        if (cancelled) return;
        setCustomers(custs);
        setRateHistory(rates);
        if (custs.length > 0) {
          setSelectedCustomerId((prev) =>
            custs.some((c) => c.id === prev) ? prev : custs[0].id
          );
        }
      })
      .catch((err) => {
        if (!cancelled) {
          showToast((err as Error).message || 'Could not load customers.', 'error');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [vendorProfile, showToast]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) || null,
    [customers, selectedCustomerId]
  );

  const subscriptions: CustomerMilkSubscription[] = useMemo(() => {
    if (!selectedCustomer) return [];
    if (selectedCustomer.subscriptions && selectedCustomer.subscriptions.length > 0) {
      return selectedCustomer.subscriptions;
    }
    return [
      {
        milkTypeId: selectedCustomer.defaultMilkTypeId,
        milkTypeName: 'Milk',
        defaultQuantityMl: selectedCustomer.defaultQuantityMl,
        ratePaisePerLitre: selectedCustomer.ratePaisePerLitre,
      },
    ];
  }, [selectedCustomer]);

  useEffect(() => {
    if (subscriptions.length === 0) {
      setSelectedMilkTypeId('');
      return;
    }
    setSelectedMilkTypeId((prev) =>
      subscriptions.some((s) => s.milkTypeId === prev) ? prev : subscriptions[0].milkTypeId
    );
  }, [subscriptions]);

  const activeSub = useMemo(
    () => subscriptions.find((s) => s.milkTypeId === selectedMilkTypeId) || subscriptions[0] || null,
    [subscriptions, selectedMilkTypeId]
  );

  const entryMode: CustomerEntryMode = useMemo(() => {
    if (!selectedCustomer) return 'combined';
    if (selectedCustomer.entryMode) return selectedCustomer.entryMode;
    return subscriptions.some((s) => (s.eveningQuantityMl || 0) > 0) ? 'day_night' : 'combined';
  }, [selectedCustomer, subscriptions]);

  const loadMonthEntries = useCallback(async () => {
    if (!vendorProfile || !selectedCustomerId) return;
    setEntriesLoading(true);
    try {
      const list = await listCustomerEntriesInRange(
        vendorProfile.id,
        selectedCustomerId,
        monthStartStr,
        monthEndStr
      );
      setMonthEntries(list);
    } catch (err) {
      showToast((err as Error).message || 'Could not load calendar entries.', 'error');
    } finally {
      setEntriesLoading(false);
    }
  }, [vendorProfile, selectedCustomerId, monthStartStr, monthEndStr, showToast]);

  useEffect(() => {
    void loadMonthEntries();
  }, [loadMonthEntries]);

  const daysInMonth = useMemo(
    () => eachDayOfInterval({ start: startOfMonth(monthStartDate), end: monthEndDate }),
    [monthStartDate, monthEndDate]
  );

  const leadingEmptyDays = useMemo(() => {
    const jsDay = getDay(startOfMonth(monthStartDate));
    return (jsDay + 6) % 7;
  }, [monthStartDate]);

  const entryMap = useMemo(() => {
    const map = new Map<string, { day?: MilkEntry; night?: MilkEntry }>();
    for (const e of monthEntries) {
      if (activeSub && e.milkTypeId !== activeSub.milkTypeId) continue;
      const item = map.get(e.date) || {};
      if (e.shift === 'evening') {
        item.night = e;
      } else {
        item.day = e;
      }
      map.set(e.date, item);
    }
    return map;
  }, [monthEntries, activeSub]);

  const pendingDefaultDates = useMemo(() => {
    if (!selectedCustomer || !activeSub) return [];
    const effectiveEnd = monthEndStr < todayISO ? monthEndStr : todayISO;
    const dates: string[] = [];

    for (const d of daysInMonth) {
      const iso = format(d, 'yyyy-MM-dd');
      if (iso < selectedCustomer.joiningDate || iso > effectiveEnd) continue;
      const saved = entryMap.get(iso);
      const missingDay = !saved?.day;
      const missingNight =
        entryMode === 'day_night' && (activeSub.eveningQuantityMl || 0) > 0 && !saved?.night;
      if (missingDay || missingNight) {
        dates.push(iso);
      }
    }
    return dates;
  }, [selectedCustomer, activeSub, monthEndStr, todayISO, daysInMonth, entryMap, entryMode]);

  const handleSaveAllPendingDefaults = async () => {
    if (!vendorProfile || !selectedCustomer || !activeSub || pendingDefaultDates.length === 0) return;

    const batchItems: BatchMilkEntryInput[] = [];
    for (const iso of pendingDefaultDates) {
      const saved = entryMap.get(iso);
      const rate = resolveEffectiveRatePaise(
        iso,
        selectedCustomer,
        activeSub.milkTypeId,
        rateHistory,
        activeSub.ratePaisePerLitre
      );

      if (!saved?.day) {
        batchItems.push({
          customerId: selectedCustomer.id,
          customerName: selectedCustomer.name,
          milkTypeId: activeSub.milkTypeId,
          milkTypeName: activeSub.milkTypeName,
          date: iso,
          shift: 'morning',
          quantityMl: activeSub.defaultQuantityMl,
          ratePaisePerLitre: rate,
        });
      }

      if (entryMode === 'day_night' && (activeSub.eveningQuantityMl || 0) > 0 && !saved?.night) {
        batchItems.push({
          customerId: selectedCustomer.id,
          customerName: selectedCustomer.name,
          milkTypeId: activeSub.milkTypeId,
          milkTypeName: activeSub.milkTypeName,
          date: iso,
          shift: 'evening',
          quantityMl: activeSub.eveningQuantityMl || 0,
          ratePaisePerLitre: rate,
        });
      }
    }

    if (batchItems.length === 0) return;

    setSavingBatch(true);
    try {
      await saveMilkEntriesBatch(vendorProfile.id, batchItems);
      showToast(
        `Confirmed ${pendingDefaultDates.length} day(s) of default milk for ${selectedCustomer.name}!`,
        'success'
      );
      await loadMonthEntries();
    } catch (err) {
      showToast((err as Error).message || 'Could not save default entries.', 'error');
    } finally {
      setSavingBatch(false);
    }
  };

  const handleApplyHoldRange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorProfile || !selectedCustomer) return;

    if (!holdFrom || !holdTo || holdFrom > holdTo) {
      showToast('"From" date must be on or before "To" date.', 'error');
      return;
    }
    if (!holdReason.trim()) {
      showToast('Please enter a reason for pausing delivery.', 'error');
      return;
    }

    const rangeDays = eachDayOfInterval({
      start: parseISO(holdFrom),
      end: parseISO(holdTo),
    });

    if (rangeDays.length > 62) {
      showToast('Hold duration cannot exceed 62 days at once.', 'error');
      return;
    }

    const batchItems: BatchMilkEntryInput[] = [];
    const formattedReason = `Hold: ${holdReason.trim()}`;

    for (const dayDate of rangeDays) {
      const iso = format(dayDate, 'yyyy-MM-dd');
      for (const sub of subscriptions) {
        const rate = resolveEffectiveRatePaise(
          iso,
          selectedCustomer,
          sub.milkTypeId,
          rateHistory,
          sub.ratePaisePerLitre
        );
        batchItems.push({
          customerId: selectedCustomer.id,
          customerName: selectedCustomer.name,
          milkTypeId: sub.milkTypeId,
          milkTypeName: sub.milkTypeName,
          date: iso,
          shift: 'morning',
          quantityMl: 0,
          ratePaisePerLitre: rate,
          reason: formattedReason,
        });

        if (entryMode === 'day_night') {
          batchItems.push({
            customerId: selectedCustomer.id,
            customerName: selectedCustomer.name,
            milkTypeId: sub.milkTypeId,
            milkTypeName: sub.milkTypeName,
            date: iso,
            shift: 'evening',
            quantityMl: 0,
            ratePaisePerLitre: rate,
            reason: formattedReason,
          });
        }
      }
    }

    setSavingHold(true);
    try {
      await saveMilkEntriesBatch(vendorProfile.id, batchItems);
      showToast(
        `Paused delivery (${rangeDays.length} day(s)) for ${selectedCustomer.name}!`,
        'success'
      );
      setHoldOpen(false);
      await loadMonthEntries();
    } catch (err) {
      showToast((err as Error).message || 'Could not apply delivery hold.', 'error');
    } finally {
      setSavingHold(false);
    }
  };

  const openBulkModal = () => {
    if (!activeSub) return;
    const defaultFrom = format(subDays(new Date(), 3), 'yyyy-MM-dd');
    setBulkFrom(selectedMonth === todayISO.slice(0, 7) ? defaultFrom : monthStartStr);
    setBulkTo(selectedMonth === todayISO.slice(0, 7) ? todayISO : monthEndStr);
    setBulkDayQty(formatLitresNumber(activeSub.defaultQuantityMl));
    setBulkNightQty(formatLitresNumber(activeSub.eveningQuantityMl || 0));
    setBulkNote('');
    setBulkOpen(true);
  };

  const handleSaveBulkRange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorProfile || !selectedCustomer || !activeSub) return;

    if (!bulkFrom || !bulkTo || bulkFrom > bulkTo) {
      showToast('"From" date must be on or before "To" date.', 'error');
      return;
    }

    const dayNum = parseFloat(bulkDayQty || '0');
    const nightNum = entryMode === 'day_night' ? parseFloat(bulkNightQty || '0') : 0;
    if (!Number.isFinite(dayNum) || dayNum < 0 || dayNum > 500) {
      showToast('Quantity must be between 0 and 500 Litres.', 'error');
      return;
    }
    if (entryMode === 'day_night' && (!Number.isFinite(nightNum) || nightNum < 0 || nightNum > 500)) {
      showToast('Night quantity must be between 0 and 500 Litres.', 'error');
      return;
    }

    const rangeDays = eachDayOfInterval({
      start: parseISO(bulkFrom),
      end: parseISO(bulkTo),
    });

    if (rangeDays.length > 62) {
      showToast('Bulk range cannot exceed 62 days at once.', 'error');
      return;
    }

    const batchItems: BatchMilkEntryInput[] = [];
    const trimmedNote = bulkNote.trim();

    for (const dayDate of rangeDays) {
      const iso = format(dayDate, 'yyyy-MM-dd');
      const rate = resolveEffectiveRatePaise(
        iso,
        selectedCustomer,
        activeSub.milkTypeId,
        rateHistory,
        activeSub.ratePaisePerLitre
      );
      batchItems.push({
        customerId: selectedCustomer.id,
        customerName: selectedCustomer.name,
        milkTypeId: activeSub.milkTypeId,
        milkTypeName: activeSub.milkTypeName,
        date: iso,
        shift: 'morning',
        quantityMl: litresToMl(dayNum),
        ratePaisePerLitre: rate,
        ...(trimmedNote ? { reason: trimmedNote } : {}),
      });

      if (entryMode === 'day_night') {
        batchItems.push({
          customerId: selectedCustomer.id,
          customerName: selectedCustomer.name,
          milkTypeId: activeSub.milkTypeId,
          milkTypeName: activeSub.milkTypeName,
          date: iso,
          shift: 'evening',
          quantityMl: litresToMl(nightNum),
          ratePaisePerLitre: rate,
          ...(trimmedNote ? { reason: trimmedNote } : {}),
        });
      }
    }

    setSavingBulk(true);
    try {
      await saveMilkEntriesBatch(vendorProfile.id, batchItems);
      showToast(
        `Saved ${rangeDays.length} day(s) of milk entries for ${selectedCustomer.name}!`,
        'success'
      );
      setBulkOpen(false);
      await loadMonthEntries();
    } catch (err) {
      showToast((err as Error).message || 'Could not save bulk entries.', 'error');
    } finally {
      setSavingBulk(false);
    }
  };

  const openDateEditor = (isoDate: string) => {
    if (!activeSub) return;
    const saved = entryMap.get(isoDate);
    setEditingDate(isoDate);
    setDayQtyInput(
      saved?.day
        ? formatLitresNumber(saved.day.quantityMl)
        : formatLitresNumber(activeSub.defaultQuantityMl)
    );
    setNightQtyInput(
      saved?.night
        ? formatLitresNumber(saved.night.quantityMl)
        : formatLitresNumber(activeSub.eveningQuantityMl || 0)
    );
    setReasonInput(saved?.day?.reason || saved?.night?.reason || '');
  };

  // Determine dynamic reason chips based on whether qty is zero, less, or more than default!
  const changeDirection = useMemo<'same' | 'zero' | 'less' | 'more'>(() => {
    if (!activeSub) return 'same';
    const dayMl = litresToMl(dayQtyInput || '0');
    const nightMl = entryMode === 'day_night' ? litresToMl(nightQtyInput || '0') : 0;
    const enteredTotal = dayMl + nightMl;
    const defaultTotal =
      activeSub.defaultQuantityMl +
      (entryMode === 'day_night' ? activeSub.eveningQuantityMl || 0 : 0);

    if (enteredTotal === defaultTotal && dayMl === activeSub.defaultQuantityMl) {
      return 'same';
    }
    if (enteredTotal === 0) return 'zero';
    if (enteredTotal < defaultTotal) return 'less';
    return 'more';
  }, [activeSub, dayQtyInput, nightQtyInput, entryMode]);

  const dynamicReasonChips = useMemo(() => {
    if (changeDirection === 'zero') return ZERO_REASONS;
    if (changeDirection === 'less') return LESS_REASONS;
    if (changeDirection === 'more') return EXTRA_REASONS;
    return [];
  }, [changeDirection]);

  const handleSaveDateModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorProfile || !selectedCustomer || !activeSub || !editingDate) return;

    const dayNum = parseFloat(dayQtyInput || '0');
    const nightNum = entryMode === 'day_night' ? parseFloat(nightQtyInput || '0') : 0;
    if (!Number.isFinite(dayNum) || dayNum < 0 || dayNum > 500) {
      showToast('Quantity must be between 0 and 500 Litres.', 'error');
      return;
    }
    if (entryMode === 'day_night' && (!Number.isFinite(nightNum) || nightNum < 0 || nightNum > 500)) {
      showToast('Night quantity must be between 0 and 500 Litres.', 'error');
      return;
    }

    if (changeDirection !== 'same' && !reasonInput.trim()) {
      showToast('Please select or enter a reason for changing the default quantity.', 'error');
      return;
    }

    const saved = entryMap.get(editingDate);
    const effectiveRate = resolveEffectiveRatePaise(
      editingDate,
      selectedCustomer,
      activeSub.milkTypeId,
      rateHistory,
      activeSub.ratePaisePerLitre
    );

    const items: BatchMilkEntryInput[] = [
      {
        customerId: selectedCustomer.id,
        customerName: selectedCustomer.name,
        milkTypeId: activeSub.milkTypeId,
        milkTypeName: activeSub.milkTypeName,
        date: editingDate,
        shift: 'morning',
        quantityMl: litresToMl(dayNum),
        ratePaisePerLitre: effectiveRate,
        reason: changeDirection !== 'same' ? reasonInput.trim() : '',
        existingCreatedAt: saved?.day?.createdAt,
      },
    ];

    if (entryMode === 'day_night') {
      items.push({
        customerId: selectedCustomer.id,
        customerName: selectedCustomer.name,
        milkTypeId: activeSub.milkTypeId,
        milkTypeName: activeSub.milkTypeName,
        date: editingDate,
        shift: 'evening',
        quantityMl: litresToMl(nightNum),
        ratePaisePerLitre: effectiveRate,
        reason: changeDirection !== 'same' ? reasonInput.trim() : '',
        existingCreatedAt: saved?.night?.createdAt,
      });
    }

    setSavingDate(true);
    try {
      await saveMilkEntriesBatch(vendorProfile.id, items);
      showToast(`Saved entry for ${formatDisplayDate(editingDate)}!`, 'success');
      setEditingDate(null);
      await loadMonthEntries();
    } catch (err) {
      showToast((err as Error).message || 'Could not save entry.', 'error');
    } finally {
      setSavingDate(false);
    }
  };

  // Monthly totals computed clearly from saved entries in Firestore
  const monthStats = useMemo(() => {
    let savedMl = 0;
    let savedPaise = 0;
    const savedDates = new Set<string>();
    const reasonEntries: Array<{ date: string; qtyMl: number; reason: string }> = [];

    for (const e of monthEntries) {
      if (activeSub && e.milkTypeId !== activeSub.milkTypeId) continue;
      savedMl += e.quantityMl;
      savedPaise += e.amountPaise;
      savedDates.add(e.date);
      if (e.reason) {
        const existing = reasonEntries.find((r) => r.date === e.date);
        if (existing) {
          existing.qtyMl += e.quantityMl;
        } else {
          reasonEntries.push({ date: e.date, qtyMl: e.quantityMl, reason: e.reason });
        }
      }
    }
    return {
      savedMl,
      savedPaise,
      savedDayCount: savedDates.size,
      reasonEntries: reasonEntries.sort((a, b) => b.date.localeCompare(a.date)),
    };
  }, [monthEntries, activeSub]);

  const shiftMonth = (delta: number) => {
    const next = delta > 0 ? addMonths(monthStartDate, 1) : subMonths(monthStartDate, 1);
    setSelectedMonth(format(next, 'yyyy-MM'));
  };

  const filteredPickerCustomers = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.whatsappNumber || c.mobileNumber).includes(q)
    );
  }, [customers, pickerSearch]);

  if (loading) {
    return <CowMilkingLoader label="Loading monthly milk calendar..." />;
  }

  if (customers.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="No active customers yet"
        description="Add your first customer to view and manage their monthly milk calendar."
        actionLabel="+ Add Customer"
        onAction={() => navigate('/customers?new=1')}
      />
    );
  }

  return (
    <div className="space-y-3.5">
      {/* Sleek Compact Header: Month & Year + Customer Picker + Hold Action */}
      <div className="rounded-2xl bg-white border border-[#E2E8F0] p-3.5 shadow-xs space-y-3">
        {/* Row 1: Month Pill + Hold Action */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-[#F6F8F6] rounded-xl p-1 border border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="p-1.5 rounded-lg hover:bg-white text-[#17231F]"
              aria-label="Previous month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <label className="relative px-2 py-1 cursor-pointer text-sm font-bold text-[#17231F] whitespace-nowrap">
              {monthTitle}
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                aria-label="Choose month and year"
              />
            </label>

            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="p-1.5 rounded-lg hover:bg-white text-[#17231F]"
              aria-label="Next month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={openBulkModal}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-[#087F5B]/10 text-[#087F5B] text-xs font-bold hover:bg-[#087F5B]/15 shrink-0"
              title="Fill multiple past or current days at once"
            >
              <CalendarPlus className="w-4 h-4" />
              <span>Bulk</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setHoldFrom(todayISO);
                setHoldTo(format(addDays(new Date(), 3), 'yyyy-MM-dd'));
                setHoldReason('Out of station');
                setHoldOpen(true);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-[#F59E0B]/15 text-[#B45309] text-xs font-bold hover:bg-[#F59E0B]/20 shrink-0"
            >
              <PauseCircle className="w-4 h-4" />
              <span>Hold</span>
            </button>
          </div>
        </div>

        {/* Row 2: Tap-to-Switch Customer Pill */}
        {selectedCustomer && (
          <button
            type="button"
            onClick={() => {
              setPickerSearch('');
              setPickerSearchOpen(false);
              setPickerOpen(true);
            }}
            className="w-full flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#087F5B]/40 text-left transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[#087F5B] text-white font-bold text-sm flex items-center justify-center shrink-0">
                {selectedCustomer.name.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold text-[#17231F] truncate">
                    {selectedCustomer.name}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                      selectedCustomer.transactionType === 'purchase'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-[#087F5B]/10 text-[#087F5B]'
                    }`}
                  >
                    {selectedCustomer.transactionType === 'purchase' ? 'Purchase' : 'Sell'}
                  </span>
                  {entryMode === 'day_night' ? (
                    <Moon className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  ) : (
                    <Sun className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                  )}
                </div>
                {activeSub && (
                  <p className="text-[11px] text-[#64748B] truncate">
                    {activeSub.milkTypeName} •{' '}
                    {formatINR(
                      resolveEffectiveRatePaise(
                        monthStartStr,
                        selectedCustomer,
                        activeSub.milkTypeId,
                        rateHistory,
                        activeSub.ratePaisePerLitre
                      )
                    )}
                    /L
                    {activeSub.hikeRatePaisePerLitre &&
                      activeSub.hikeEffectiveFrom &&
                      activeSub.hikeEffectiveFrom > monthStartStr &&
                      activeSub.hikeEffectiveFrom <= monthEndStr && (
                        <span className="ml-1 text-[#B45309] font-semibold">
                          → {formatINR(activeSub.hikeRatePaisePerLitre)}/L from{' '}
                          {formatDisplayDate(activeSub.hikeEffectiveFrom)}
                        </span>
                      )}
                  </p>
                )}
              </div>
            </div>

            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#E2E8F0] text-[11px] font-semibold text-[#087F5B] shrink-0">
              Switch
              <ChevronDown className="w-3.5 h-3.5" />
            </span>
          </button>
        )}

        {/* Milk Type Switcher (only shown if customer subscribes to 2+ milk types) */}
        {subscriptions.length > 1 && activeSub && (
          <div className="flex flex-wrap gap-1.5">
            {subscriptions.map((sub) => (
              <button
                key={sub.milkTypeId}
                type="button"
                onClick={() => setSelectedMilkTypeId(sub.milkTypeId)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                  sub.milkTypeId === activeSub.milkTypeId
                    ? 'bg-[#087F5B] text-white border-[#087F5B]'
                    : 'bg-white text-[#64748B] border-[#E2E8F0]'
                }`}
              >
                {sub.milkTypeName}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Clear Icon-Driven Month Summary (Milk Bottle Icon + Total Milk Delivered) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="grid grid-cols-3 gap-2 flex-1">
          <div className="rounded-2xl bg-white border border-[#E2E8F0] px-2.5 py-2.5 flex flex-col items-center text-center">
            <Milk className="w-4 h-4 text-[#087F5B] mb-0.5" />
            <p className="text-sm font-bold text-[#17231F] tabular-nums">
              {formatLitres(monthStats.savedMl)}
            </p>
            <p className="text-[10px] text-[#64748B] leading-tight">Total Milk Delivered</p>
          </div>

          <div className="rounded-2xl bg-white border border-[#E2E8F0] px-2.5 py-2.5 flex flex-col items-center text-center">
            <IndianRupee className="w-4 h-4 text-[#087F5B] mb-0.5" />
            <p className="text-sm font-bold text-[#087F5B] tabular-nums">
              {formatINR(monthStats.savedPaise)}
            </p>
            <p className="text-[10px] text-[#64748B] leading-tight">Month Bill Est.</p>
          </div>

          <div className="rounded-2xl bg-white border border-[#E2E8F0] px-2.5 py-2.5 flex flex-col items-center text-center">
            <CalendarCheck className="w-4 h-4 text-[#20A477] mb-0.5" />
            <p className="text-sm font-bold text-[#17231F] tabular-nums">
              {monthStats.savedDayCount} / {daysInMonth.length}
            </p>
            <p className="text-[10px] text-[#64748B] leading-tight">Days Recorded</p>
          </div>
        </div>

        {pendingDefaultDates.length > 0 && (
          <button
            type="button"
            disabled={savingBatch}
            onClick={() => void handleSaveAllPendingDefaults()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-2xl bg-[#087F5B] text-white text-xs font-bold hover:bg-[#066347] shadow-xs disabled:opacity-60 shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            {savingBatch
              ? 'Confirming...'
              : `Confirm ${pendingDefaultDates.length} Default Day(s)`}
          </button>
        )}
      </div>

      {/* Monthly Calendar Grid */}
      {entriesLoading ? (
        <CowMilkingLoader label="Loading calendar entries..." />
      ) : (
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-2.5 sm:p-4 shadow-xs">
          {/* Compact Visual Legend */}
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#64748B] mb-3 px-1">
            <span className="inline-flex items-center gap-1">
              <Check className="w-3 h-3 text-[#16A34A]" /> Confirmed
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full border border-dashed border-[#087F5B]" />{' '}
              Default preview
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" /> Changed / Hold
            </span>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-1.5">
            {WEEKDAYS.map((wd) => (
              <div
                key={wd}
                className="text-center text-[11px] font-bold text-[#64748B] uppercase py-1"
              >
                {wd}
              </div>
            ))}
          </div>

          {/* Calendar Cells */}
          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {Array.from({ length: leadingEmptyDays }).map((_, i) => (
              <div key={`empty-${i}`} className="min-h-[68px] sm:min-h-[82px]" />
            ))}

            {daysInMonth.map((dayDate) => {
              const iso = format(dayDate, 'yyyy-MM-dd');
              const dayNum = format(dayDate, 'd');
              const saved = entryMap.get(iso);
              const isBeforeJoin = selectedCustomer ? iso < selectedCustomer.joiningDate : false;
              const isFuture = iso > todayISO;
              const isToday = iso === todayISO;
              const hasSaved = Boolean(saved?.day || saved?.night);
              const hasReason = Boolean(saved?.day?.reason || saved?.night?.reason);

              const dayDisplayMl = saved?.day
                ? saved.day.quantityMl
                : !isBeforeJoin && !isFuture && activeSub
                  ? activeSub.defaultQuantityMl
                  : null;
              const nightDisplayMl =
                entryMode === 'day_night'
                  ? saved?.night
                    ? saved.night.quantityMl
                    : !isBeforeJoin && !isFuture && activeSub
                      ? activeSub.eveningQuantityMl || 0
                      : null
                  : null;

              const isZero =
                hasSaved &&
                (saved?.day?.quantityMl || 0) === 0 &&
                (saved?.night?.quantityMl || 0) === 0;

              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => openDateEditor(iso)}
                  className={`min-h-[68px] sm:min-h-[84px] rounded-xl p-1.5 sm:p-2 flex flex-col justify-between text-left border transition-all active:scale-[0.97] ${
                    isZero
                      ? 'bg-slate-100 border-[#F59E0B]/50 text-[#64748B]'
                      : hasReason
                        ? 'bg-[#F59E0B]/10 border-[#F59E0B]/60 hover:border-[#F59E0B]'
                        : hasSaved
                          ? 'bg-[#16A34A]/8 border-[#16A34A]/45 hover:border-[#16A34A]'
                          : !isBeforeJoin && !isFuture
                            ? 'bg-[#087F5B]/[0.03] border-dashed border-[#087F5B]/35 hover:border-[#087F5B]'
                            : 'bg-white border-[#E2E8F0] text-[#64748B] hover:border-[#087F5B]/50'
                  } ${isToday ? 'ring-2 ring-[#087F5B] ring-offset-1' : ''}`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-xs font-bold ${
                        isToday ? 'text-[#087F5B]' : 'text-[#17231F]'
                      }`}
                    >
                      {dayNum}
                    </span>
                    {isZero ? (
                      <PauseCircle className="w-3 h-3 text-[#B45309]" />
                    ) : hasReason ? (
                      <span
                        className="w-2 h-2 rounded-full bg-[#F59E0B]"
                        title={saved?.day?.reason || saved?.night?.reason}
                      />
                    ) : hasSaved ? (
                      <Check className="w-3 h-3 text-[#16A34A]" />
                    ) : null}
                  </div>

                  {dayDisplayMl !== null && (
                    <div className="mt-1 space-y-0.5 leading-tight">
                      {isZero ? (
                        <p className="text-[10px] font-semibold text-[#B45309]">0 L</p>
                      ) : entryMode === 'day_night' ? (
                        <>
                          <div className="flex items-center gap-0.5 text-[10px] sm:text-[11px] font-bold text-[#17231F] tabular-nums">
                            <Sun className="w-2.5 h-2.5 text-[#F59E0B] shrink-0" />
                            <span className="truncate">{formatLitresNumber(dayDisplayMl)}</span>
                          </div>
                          <div className="flex items-center gap-0.5 text-[10px] sm:text-[11px] font-bold text-indigo-700 tabular-nums">
                            <Moon className="w-2.5 h-2.5 text-indigo-500 shrink-0" />
                            <span className="truncate">
                              {formatLitresNumber(nightDisplayMl ?? 0)}
                            </span>
                          </div>
                        </>
                      ) : (
                        <p className="text-[11px] sm:text-xs font-bold text-[#087F5B] truncate tabular-nums">
                          {formatLitres(dayDisplayMl)}
                        </p>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Edited Entries & Hold Log */}
      {monthStats.reasonEntries.length > 0 && (
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-xs">
          <h2 className="text-xs font-bold text-[#17231F] uppercase tracking-wider flex items-center gap-1.5 mb-2.5">
            <MessageSquareText className="w-3.5 h-3.5 text-[#F59E0B]" />
            Changes &amp; Holds ({monthStats.reasonEntries.length})
          </h2>
          <div className="divide-y divide-[#E2E8F0]">
            {monthStats.reasonEntries.map((item) => (
              <button
                key={item.date}
                type="button"
                onClick={() => openDateEditor(item.date)}
                className="w-full py-2 flex items-center justify-between gap-2 text-left hover:bg-[#F6F8F6] px-1 rounded-lg"
              >
                <div>
                  <p className="text-xs font-semibold text-[#17231F]">
                    {formatDisplayDate(item.date)} • {formatLitres(item.qtyMl)}
                  </p>
                  <p className="text-xs text-[#B45309]">{item.reason}</p>
                </div>
                <span className="text-[11px] font-semibold text-[#087F5B]">Edit</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Customer Picker Sheet Modal (Search input opens only when user taps Search icon) */}
      {pickerOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4">
          <div className="w-full sm:max-w-md max-h-[82vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
              <h2 className="text-base font-bold text-[#17231F]">Select Customer</h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setPickerSearchOpen((open) => {
                      if (open) setPickerSearch('');
                      return !open;
                    });
                  }}
                  className={`p-2 rounded-xl transition-colors ${
                    pickerSearchOpen
                      ? 'bg-[#087F5B]/10 text-[#087F5B]'
                      : 'text-[#64748B] hover:bg-[#F6F8F6]'
                  }`}
                  aria-label="Search customers"
                >
                  <Search className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setPickerOpen(false)}
                  className="p-1.5 rounded-xl text-[#64748B] hover:bg-[#F6F8F6]"
                  aria-label="Close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {pickerSearchOpen && (
              <div className="relative my-3">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  autoFocus
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Type customer name or number..."
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-sm"
                />
              </div>
            )}

            <div className="flex-1 overflow-y-auto divide-y divide-[#E2E8F0] mt-2">
              {filteredPickerCustomers.map((c) => {
                const selected = c.id === selectedCustomerId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedCustomerId(c.id);
                      setPickerOpen(false);
                    }}
                    className={`w-full py-3 px-2 flex items-center justify-between text-left rounded-xl ${
                      selected ? 'bg-[#087F5B]/10' : 'hover:bg-[#F6F8F6]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-[#087F5B]/15 text-[#087F5B] font-bold text-sm flex items-center justify-center shrink-0">
                        {c.name.slice(0, 1).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-bold text-[#17231F] truncate">{c.name}</p>
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                              c.transactionType === 'purchase'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-[#087F5B]/10 text-[#087F5B]'
                            }`}
                          >
                            {c.transactionType === 'purchase' ? 'Purchase' : 'Sell'}
                          </span>
                        </div>
                        <p className="text-xs text-[#64748B]">
                          {c.whatsappNumber || c.mobileNumber}
                        </p>
                      </div>
                    </div>
                    {selected && <Check className="w-4 h-4 text-[#087F5B] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Hold / Pause Delivery Range Modal */}
      {holdOpen && selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4">
          <form
            onSubmit={handleApplyHoldRange}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
              <div>
                <h2 className="text-base font-bold text-[#17231F]">Hold Milk Delivery</h2>
                <p className="text-xs text-[#64748B]">
                  Mark 0 L (Not Delivered) for {selectedCustomer.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHoldOpen(false)}
                className="p-1.5 rounded-xl text-[#64748B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#17231F] mb-1">
                  From Date <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={holdFrom}
                  onChange={(e) => setHoldFrom(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#17231F] mb-1">
                  To Date <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={holdTo}
                  onChange={(e) => setHoldTo(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] text-sm"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#17231F]">
                Reason <span className="text-[#DC2626]">*</span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {HOLD_REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setHoldReason(r)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                      holdReason === r
                        ? 'bg-[#087F5B] text-white border-[#087F5B]'
                        : 'bg-[#F8FAFC] text-[#17231F] border-[#E2E8F0]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <input
                type="text"
                required
                value={holdReason}
                onChange={(e) => setHoldReason(e.target.value)}
                placeholder="Enter reason for holding delivery"
                className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] text-sm"
              />
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setHoldOpen(false)}
                className="px-4 py-3 rounded-xl border border-[#E2E8F0] text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingHold}
                className="flex-1 py-3 rounded-xl bg-[#087F5B] text-white text-sm font-bold hover:bg-[#066347] disabled:opacity-60"
              >
                {savingHold ? 'Applying Hold...' : 'Apply Hold (0 L)'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bulk Date-Range Entry Modal */}
      {bulkOpen && selectedCustomer && activeSub && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4">
          <form
            onSubmit={handleSaveBulkRange}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
              <div>
                <h2 className="text-base font-bold text-[#17231F]">Bulk Milk Entry</h2>
                <p className="text-xs text-[#64748B]">
                  Save past, current, or full-month entries for {selectedCustomer.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="p-1.5 rounded-xl text-[#64748B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setBulkFrom(format(subDays(new Date(), 3), 'yyyy-MM-dd'));
                  setBulkTo(todayISO);
                }}
                className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F8FAFC] border border-[#E2E8F0] text-[#17231F] hover:border-[#087F5B]"
              >
                Last 4 Days
              </button>
              <button
                type="button"
                onClick={() => {
                  setBulkFrom(monthStartStr);
                  setBulkTo(monthEndStr < todayISO ? monthEndStr : todayISO);
                }}
                className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F8FAFC] border border-[#E2E8F0] text-[#17231F] hover:border-[#087F5B]"
              >
                1st – Today
              </button>
              <button
                type="button"
                onClick={() => {
                  setBulkFrom(monthStartStr);
                  setBulkTo(monthEndStr);
                }}
                className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F8FAFC] border border-[#E2E8F0] text-[#17231F] hover:border-[#087F5B]"
              >
                Full Month
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#17231F] mb-1">
                  From Date <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={bulkFrom}
                  onChange={(e) => setBulkFrom(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#17231F] mb-1">
                  To Date <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={bulkTo}
                  onChange={(e) => setBulkTo(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] text-sm"
                />
              </div>
            </div>

            <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#17231F]">
                  <Sun className="w-4 h-4 text-[#F59E0B]" />
                  {entryMode === 'day_night' ? 'Day Qty per day (L)' : 'Daily Qty (L)'}
                </span>
                <span className="text-[11px] text-[#64748B]">
                  {activeSub.milkTypeName} • {formatINR(activeSub.ratePaisePerLitre)}/L
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.max(0, litresToMl(bulkDayQty || '0') - 500);
                    setBulkDayQty(formatLitresNumber(next));
                  }}
                  className="w-11 h-11 rounded-xl border border-[#E2E8F0] bg-white flex items-center justify-center"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  type="number"
                  step="0.25"
                  min="0"
                  max="500"
                  inputMode="decimal"
                  value={bulkDayQty}
                  onChange={(e) => setBulkDayQty(e.target.value)}
                  className="flex-1 h-11 px-3 rounded-xl border border-[#E2E8F0] bg-white text-center text-base font-bold tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.min(500000, litresToMl(bulkDayQty || '0') + 500);
                    setBulkDayQty(formatLitresNumber(next));
                  }}
                  className="w-11 h-11 rounded-xl border border-[#E2E8F0] bg-white flex items-center justify-center"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {entryMode === 'day_night' && (
              <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 space-y-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#17231F]">
                  <Moon className="w-4 h-4 text-indigo-500" />
                  Night Qty per day (L)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.max(0, litresToMl(bulkNightQty || '0') - 500);
                      setBulkNightQty(formatLitresNumber(next));
                    }}
                    className="w-11 h-11 rounded-xl border border-[#E2E8F0] bg-white flex items-center justify-center"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    type="number"
                    step="0.25"
                    min="0"
                    max="500"
                    inputMode="decimal"
                    value={bulkNightQty}
                    onChange={(e) => setBulkNightQty(e.target.value)}
                    className="flex-1 h-11 px-3 rounded-xl border border-[#E2E8F0] bg-white text-center text-base font-bold tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.min(500000, litresToMl(bulkNightQty || '0') + 500);
                      setBulkNightQty(formatLitresNumber(next));
                    }}
                    className="w-11 h-11 rounded-xl border border-[#E2E8F0] bg-white flex items-center justify-center"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#17231F] mb-1">
                Note / Reason (optional)
              </label>
              <input
                type="text"
                value={bulkNote}
                onChange={(e) => setBulkNote(e.target.value)}
                placeholder="e.g., Added pending days together"
                className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] text-sm"
              />
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="px-4 py-3 rounded-xl border border-[#E2E8F0] text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingBulk}
                className="flex-1 py-3 rounded-xl bg-[#087F5B] text-white text-sm font-bold hover:bg-[#066347] disabled:opacity-60"
              >
                {savingBulk ? 'Saving...' : 'Save Entries'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Date Entry Edit Modal with Dynamic Reason Suggestions */}
      {editingDate && selectedCustomer && activeSub && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4">
          <form
            onSubmit={handleSaveDateModal}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
              <div>
                <h2 className="text-base font-bold text-[#17231F]">
                  {formatDisplayDate(editingDate)}
                </h2>
                <p className="text-xs text-[#64748B]">
                  {selectedCustomer.name} • {activeSub.milkTypeName} (
                  {formatINR(
                    resolveEffectiveRatePaise(
                      editingDate,
                      selectedCustomer,
                      activeSub.milkTypeId,
                      rateHistory,
                      activeSub.ratePaisePerLitre
                    )
                  )}
                  /L)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingDate(null)}
                className="p-1.5 rounded-xl text-[#64748B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Day / Combined Qty Input */}
            <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#17231F]">
                  <Sun className="w-4 h-4 text-[#F59E0B]" />
                  {entryMode === 'day_night' ? 'Day Qty (L)' : 'Daily Milk Qty (L)'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setDayQtyInput('0');
                    setReasonInput('');
                  }}
                  className="text-xs font-semibold text-[#DC2626] hover:underline"
                >
                  Mark 0 L
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.max(0, litresToMl(dayQtyInput || '0') - 500);
                    setDayQtyInput(formatLitresNumber(next));
                  }}
                  className="w-11 h-11 rounded-xl border border-[#E2E8F0] bg-white flex items-center justify-center"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  type="number"
                  step="0.25"
                  min="0"
                  max="500"
                  inputMode="decimal"
                  value={dayQtyInput}
                  onChange={(e) => setDayQtyInput(e.target.value)}
                  className="flex-1 h-11 px-3 rounded-xl border border-[#E2E8F0] bg-white text-center text-base font-bold tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.min(500000, litresToMl(dayQtyInput || '0') + 500);
                    setDayQtyInput(formatLitresNumber(next));
                  }}
                  className="w-11 h-11 rounded-xl border border-[#E2E8F0] bg-white flex items-center justify-center"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {entryMode === 'day_night' && (
              <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#17231F]">
                    <Moon className="w-4 h-4 text-indigo-500" />
                    Night Qty (L)
                  </span>
                  <button
                    type="button"
                    onClick={() => setNightQtyInput('0')}
                    className="text-xs font-semibold text-[#DC2626] hover:underline"
                  >
                    Mark 0 L
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.max(0, litresToMl(nightQtyInput || '0') - 500);
                      setNightQtyInput(formatLitresNumber(next));
                    }}
                    className="w-11 h-11 rounded-xl border border-[#E2E8F0] bg-white flex items-center justify-center"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    type="number"
                    step="0.25"
                    min="0"
                    max="500"
                    inputMode="decimal"
                    value={nightQtyInput}
                    onChange={(e) => setNightQtyInput(e.target.value)}
                    className="flex-1 h-11 px-3 rounded-xl border border-[#E2E8F0] bg-white text-center text-base font-bold tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.min(500000, litresToMl(nightQtyInput || '0') + 500);
                      setNightQtyInput(formatLitresNumber(next));
                    }}
                    className="w-11 h-11 rounded-xl border border-[#E2E8F0] bg-white flex items-center justify-center"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Dynamic Reason Suggestions based on Less / Zero / Extra */}
            {changeDirection !== 'same' && (
              <div className="rounded-2xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 p-3.5 space-y-2">
                <label className="block text-xs font-bold text-[#17231F]">
                  {changeDirection === 'more'
                    ? 'Reason for extra milk'
                    : changeDirection === 'zero'
                      ? 'Reason for no delivery (0 L)'
                      : 'Reason for less milk'}{' '}
                  <span className="text-[#DC2626]">*</span>
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {dynamicReasonChips.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setReasonInput(r)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                        reasonInput === r
                          ? 'bg-[#087F5B] text-white border-[#087F5B]'
                          : 'bg-white text-[#17231F] border-[#E2E8F0]'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={reasonInput}
                  onChange={(e) => setReasonInput(e.target.value)}
                  placeholder="Or type custom reason..."
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-sm"
                />
              </div>
            )}

            <div className="flex items-center justify-between text-sm px-1">
              <span className="text-[#64748B]">Date Amount:</span>
              <span className="font-bold text-[#087F5B] tabular-nums">
                {formatINR(
                  calculateEntryAmountPaise(
                    litresToMl(dayQtyInput || '0') +
                      (entryMode === 'day_night' ? litresToMl(nightQtyInput || '0') : 0),
                    resolveEffectiveRatePaise(
                      editingDate,
                      selectedCustomer,
                      activeSub.milkTypeId,
                      rateHistory,
                      activeSub.ratePaisePerLitre
                    )
                  )
                )}
              </span>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setEditingDate(null)}
                className="px-4 py-3 rounded-xl border border-[#E2E8F0] text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingDate}
                className="flex-1 py-3 rounded-xl bg-[#087F5B] text-white text-sm font-bold hover:bg-[#066347] disabled:opacity-60"
              >
                {savingDate ? 'Saving...' : 'Save Date'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
