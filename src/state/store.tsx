import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Dataset, EnrichedRecord, Priority } from '../data/types';
import { loadDataset, reclassify, ruleContext } from '../data/dataset';
import { DEFAULT_THRESHOLDS, type RuleContext, type Thresholds } from '../data/rules';

export const BUNDLED_WORKBOOK = './DNV_Instock_Dump.xlsx';
/** Same workbook base64-encoded, for static hosts that do not serve .xlsx files. */
export const BUNDLED_WORKBOOK_B64 = './DNV_Instock_Dump.xlsx.b64.txt';

async function fetchBundled(): Promise<ArrayBuffer | null> {
  try {
    const res = await fetch(BUNDLED_WORKBOOK, { cache: 'no-store' });
    const type = res.headers.get('content-type') ?? '';
    if (res.ok && !type.includes('text/html')) return await res.arrayBuffer();
  } catch { /* fall through to base64 copy */ }
  try {
    const res = await fetch(BUNDLED_WORKBOOK_B64, { cache: 'no-store' });
    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || type.includes('text/html')) return null;
    const bin = atob((await res.text()).replace(/\s+/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  } catch {
    return null;
  }
}

export type PageId =
  | 'overview' | 'distribution' | 'sku' | 'cityfc' | 'availability' | 'redistribution' | 'doh'
  | 'sales' | 'po' | 'movement' | 'waterfall' | 'decisions' | 'quality';

export interface Filters {
  zone: string[];
  city: string[];
  fc: string[];
  title: string[];
  fsn: string[];
  brand: string[];
  category: string[];
  dohBucket: string[]; // ATP_DOH_Bucket
  instockBucket: string[]; // Instock_DS_Bucket
  priority: string[];
  waterfall: string[]; // Waterfall_Loss_Primary
  search: string;
  salesFrom: string;
  salesTo: string;
}

export const EMPTY_FILTERS: Filters = {
  zone: [], city: [], fc: [], title: [], fsn: [], brand: [], category: [], dohBucket: [], instockBucket: [], priority: [], waterfall: [],
  search: '', salesFrom: '', salesTo: '',
};

export type DrawerSpec =
  | { kind: 'sku'; fsn: string }
  | { kind: 'city'; city: string }
  | { kind: 'fc'; fc: string }
  | { kind: 'record'; key: string }
  | { kind: 'list'; title: string; description?: string; formula?: string; keys: string[]; metric?: 'dsShare' | 'instock' | 'dsAtp' | 'oos' };

interface Store {
  dataset: Dataset | null;
  loading: boolean;
  error: string | null;
  loadFile: (f: File) => Promise<void>;
  reloadBundled: () => Promise<void>;
  thresholds: Thresholds;
  setThresholds: (t: Thresholds) => void;
  all: EnrichedRecord[];
  ctx: RuleContext | null;
  filters: Filters;
  setFilter: <K extends keyof Filters>(k: K, v: Filters[K]) => void;
  setFilters: (f: Filters) => void;
  clearFilters: () => void;
  activeFilterCount: number;
  filtered: EnrichedRecord[];
  page: PageId;
  setPage: (p: PageId) => void;
  drawer: DrawerSpec[];
  openDrawer: (d: DrawerSpec) => void;
  closeDrawer: () => void;
  backDrawer: () => void;
  byKey: Map<string, EnrichedRecord>;
}

const Ctx = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside provider');
  return s;
}

function matches(r: EnrichedRecord, f: Filters): boolean {
  const inList = (list: string[], v: string) => list.length === 0 || list.includes(v);
  if (!inList(f.zone, r.zone) || !inList(f.city, r.city) || !inList(f.fc, r.fcCode) || !inList(f.title, r.title) || !inList(f.fsn, r.fsn)) return false;
  if (!inList(f.brand, r.brand) || !inList(f.category, r.category) || !inList(f.dohBucket, r.atpDohBucket) || !inList(f.instockBucket, r.instockBucket)) return false;
  if (!inList(f.priority, r.cls.priority) || !inList(f.waterfall, r.waterfallPrimary)) return false;
  if (f.search.trim()) {
    const q = f.search.trim().toLowerCase();
    const hay = `${r.title} ${r.fsn} ${r.city} ${r.fcCode} ${r.brand} ${r.category} ${r.zone}`.toLowerCase();
    if (!q.split(/\s+/).every((t) => hay.includes(t))) return false;
  }
  return true;
}

const PAGE_IDS: PageId[] = ['overview', 'distribution', 'sku', 'cityfc', 'availability', 'redistribution', 'doh', 'sales', 'po', 'movement', 'waterfall', 'decisions', 'quality'];

function pageFromHash(): PageId {
  const h = window.location.hash.replace('#/', '').replace('#', '') as PageId;
  return PAGE_IDS.includes(h) ? h : 'overview';
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [thresholds, setThresholds] = useState<Thresholds>(DEFAULT_THRESHOLDS);
  const [filters, setFiltersState] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPageState] = useState<PageId>(pageFromHash);
  const [drawer, setDrawer] = useState<DrawerSpec[]>([]);

  const reloadBundled = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const buf = await fetchBundled();
      if (!buf) {
        setDataset(null);
        return; // no bundled workbook deployed → upload screen
      }
      setDataset(await loadDataset(buf, { name: 'DNV_Instock_Dump.xlsx', size: buf.byteLength, source: 'bundled' }));
    } catch (e) {
      setError((e as Error).message);
      setDataset(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadFile = useCallback(async (f: File) => {
    setLoading(true);
    setError(null);
    try {
      if (!/\.xlsx$/i.test(f.name)) throw new Error('Please choose an .xlsx workbook.');
      const ds = await loadDataset(await f.arrayBuffer(), { name: f.name, size: f.size, source: 'upload' });
      setDataset(ds);
      setFiltersState(EMPTY_FILTERS);
      setDrawer([]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reloadBundled();
  }, [reloadBundled]);

  useEffect(() => {
    const on = () => setPageState(pageFromHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  const setPage = useCallback((p: PageId) => {
    window.location.hash = `#/${p}`;
    setPageState(p);
    window.scrollTo({ top: 0 });
  }, []);

  const all = useMemo(() => (dataset ? reclassify(dataset.records, thresholds) : []), [dataset, thresholds]);
  const ctx = useMemo(() => (all.length ? ruleContext(all, thresholds) : null), [all, thresholds]);
  const byKey = useMemo(() => {
    const m = new Map<string, EnrichedRecord>();
    for (const r of all) if (!m.has(r.key)) m.set(r.key, r);
    return m;
  }, [all]);
  const filtered = useMemo(() => all.filter((r) => matches(r, filters)), [all, filters]);

  const activeFilterCount = useMemo(() => {
    let n = 0;
    (Object.keys(filters) as (keyof Filters)[]).forEach((k) => {
      const v = filters[k];
      if (Array.isArray(v) ? v.length : v) n++;
    });
    return n;
  }, [filters]);

  const value: Store = {
    dataset, loading, error, loadFile, reloadBundled, thresholds, setThresholds, all, ctx,
    filters,
    setFilter: (k, v) => setFiltersState((f) => ({ ...f, [k]: v })),
    setFilters: setFiltersState,
    clearFilters: () => setFiltersState(EMPTY_FILTERS),
    activeFilterCount, filtered, page, setPage,
    drawer,
    openDrawer: (d) => setDrawer((s) => [...s, d]),
    closeDrawer: () => setDrawer([]),
    backDrawer: () => setDrawer((s) => s.slice(0, -1)),
    byKey,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const ALL_PRIORITIES: Priority[] = ['Critical', 'High', 'Medium', 'Review required', 'Replenishment required', 'Healthy'];
