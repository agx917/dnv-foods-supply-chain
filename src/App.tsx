import { useRef, useState } from 'react';
import { useStore } from './state/store';
import { DashboardLayout } from './components/Layout';
import { DetailDrawer } from './components/Drawer';
import { ExecutiveOverview } from './pages/ExecutiveOverview';
import { InventoryDistribution } from './pages/InventoryDistribution';
import { SkuExplorer } from './pages/SkuExplorer';
import { CityFcAnalysis } from './pages/CityFcAnalysis';
import { DarkStoreAvailability } from './pages/DarkStoreAvailability';
import { Redistribution } from './pages/Redistribution';
import { DohAnalysis } from './pages/DohAnalysis';
import { SalesAnalysis } from './pages/SalesAnalysis';
import { PurchaseOrders } from './pages/PurchaseOrders';
import { StockMovement } from './pages/StockMovement';
import { WaterfallExceptions } from './pages/WaterfallExceptions';
import { DecisionMatrix } from './pages/DecisionMatrix';
import { DataQuality } from './pages/DataQuality';
import { cx } from './components/ui';

function UploadScreen() {
  const { loadFile, loading, error } = useStore();
  const ref = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  return (
    <div className="flex min-h-screen items-center justify-center px-6">
      <div className="w-full max-w-lg text-center">
        <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-b from-[#3a3a3c] to-[#1d1d1f] text-[22px] font-semibold text-white">D</div>
        <h1 className="text-[32px] font-semibold tracking-[-0.03em]">DNV Inventory Intelligence</h1>
        <p className="mt-2 text-[15px] text-ink-3">Upload the DNV Instock Dump workbook (.xlsx). It is parsed entirely in your browser — nothing is sent to a server.</p>
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) void loadFile(f); }}
          onClick={() => ref.current?.click()}
          className={cx('mt-8 cursor-pointer rounded-3xl border-2 border-dashed bg-surface px-8 py-12 transition-colors', drag ? 'border-info bg-info-bg' : 'border-line hover:border-ink-4')}
        >
          <p className="text-[15px] font-medium">{loading ? 'Reading workbook…' : 'Drop workbook here or click to choose'}</p>
          <p className="mt-1 text-[13px] text-ink-3">Expected: Sheet1 (SKU × FC inventory) and Sheet2 (waterfall exceptions)</p>
          <input ref={ref} type="file" accept=".xlsx" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void loadFile(f); }} />
        </div>
        {error && <p className="mt-4 rounded-xl bg-bad-bg px-4 py-3 text-[13px] text-bad">{error}</p>}
      </div>
    </div>
  );
}

export default function App() {
  const { dataset, loading, page } = useStore();
  if (!dataset) {
    if (loading) return <div className="flex min-h-screen items-center justify-center text-[14px] text-ink-3">Loading workbook…</div>;
    return <UploadScreen />;
  }
  return (
    <DashboardLayout>
      {page === 'overview' && <ExecutiveOverview />}
      {page === 'distribution' && <InventoryDistribution />}
      {page === 'sku' && <SkuExplorer />}
      {page === 'cityfc' && <CityFcAnalysis />}
      {page === 'availability' && <DarkStoreAvailability />}
      {page === 'redistribution' && <Redistribution />}
      {page === 'doh' && <DohAnalysis />}
      {page === 'sales' && <SalesAnalysis />}
      {page === 'po' && <PurchaseOrders />}
      {page === 'movement' && <StockMovement />}
      {page === 'waterfall' && <WaterfallExceptions />}
      {page === 'decisions' && <DecisionMatrix />}
      {page === 'quality' && <DataQuality />}
      <DetailDrawer />
    </DashboardLayout>
  );
}
