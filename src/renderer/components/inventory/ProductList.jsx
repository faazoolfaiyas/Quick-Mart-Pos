import React, { useState, useEffect, useRef, useCallback } from 'react';
import { collection, onSnapshot, query, orderBy, doc, collectionGroup } from 'firebase/firestore';
import { deleteDocSync } from '../../../db/syncWrapper';
import { db } from '../../../db/firebase';
import { Edit2, Trash2, AlertCircle, Package, Printer, X, ChevronUp, ChevronDown, Bell, ArrowDownToLine } from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import Barcode from 'react-barcode';
import EditStockModal from './EditStockModal';
import StockAlertSetupModal from './StockAlertSetupModal';
import AddStockModal from './AddStockModal';

// ─────────────────────────────────────────────
// Print Barcode Modal
// ─────────────────────────────────────────────
const PrintBarcodeModal = ({ isOpen, onClose, batch }) => {
    const printRef = useRef(null);

    const handlePrint = () => {
        const windowPrint = window.open('', '', 'width=600,height=600');
        windowPrint.document.write(`
            <html>
                <head>
                    <title>Print Barcode - ${batch?.stock_id}</title>
                    <style>
                        body { display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;margin:0;font-family:sans-serif; }
                        svg { max-width:100%;height:auto; }
                    </style>
                </head>
                <body>${printRef.current.innerHTML}</body>
            </html>
        `);
        windowPrint.document.close();
        windowPrint.focus();
        setTimeout(() => { windowPrint.print(); windowPrint.close(); }, 250);
    };

    if (!isOpen || !batch) return null;

    return (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-xs overflow-hidden flex flex-col">
                <div className="p-4 border-b border-gray-100 flex justify-between items-center">
                    <h3 className="font-bold text-gray-800">Print Batch Barcode</h3>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors">
                        <X size={20} />
                    </button>
                </div>
                <div className="p-6 flex flex-col items-center justify-center bg-gray-50" ref={printRef}>
                    <p className="text-xs text-gray-500 mb-2 uppercase tracking-widest font-semibold">
                        {batch.size && batch.size !== 'N/A' ? batch.size : ''} {batch.supplier ? `• ${batch.supplier}` : ''}
                    </p>
                    <Barcode value={batch.stock_id} format="CODE128" width={2} height={60} fontSize={13} />
                    <p className="text-xs text-gray-400 mt-1">EXP: {batch.exp || 'N/A'}</p>
                </div>
                <div className="p-4 border-t border-gray-100 flex justify-end gap-2">
                    <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded-lg transition-colors">Close</button>
                    <button onClick={handlePrint} className="px-4 py-2 text-sm font-medium text-white bg-purple-600 hover:bg-purple-700 rounded-lg flex items-center gap-2 transition-colors">
                        <Printer size={15} /> Print
                    </button>
                </div>
            </div>
        </div>
    );
};

// ─────────────────────────────────────────────
// Stock Details Popup Modal
// ─────────────────────────────────────────────
const StockDetailsModal = ({ product, onClose, onAddStock }) => {
    const { currencySymbol } = useSettings();
    const { success, error: showError } = useToast();
    const [batches, setBatches] = useState([]);
    const [loading, setLoading] = useState(true);
    const [printBatch, setPrintBatch] = useState(null);
    const [editBatch, setEditBatch] = useState(null);
    const [showAlertSetup, setShowAlertSetup] = useState(false);
    const [sortField, setSortField] = useState('exp');
    const [sortAsc, setSortAsc] = useState(true);
    const [viewMode, setViewMode] = useState('summary'); // 'summary' | 'history'
    const [historyFilterSize, setHistoryFilterSize] = useState(null);

    useEffect(() => {
        if (!product) return;
        const batchesRef = collection(db, "products", product.id, "Stock_Batches");
        const q = query(batchesRef, orderBy("createdAt", "desc"));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            setBatches(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
            setLoading(false);
        });
        return () => unsubscribe();
    }, [product?.id]);

    const totalStock = batches.reduce((sum, b) => sum + (b.current_quantity || 0), 0);

    // Group active batches by size for summary view
    const sizeGroups = React.useMemo(() => {
        const groups = {};
        batches.forEach(b => {
            if ((b.current_quantity || 0) <= 0) return; // Only active stock
            const size = b.size && b.size !== 'N/A' ? b.size : 'No Size';
            if (!groups[size]) {
                groups[size] = { size, totalStock: 0, costPrices: [], sellingPrices: [] };
            }
            groups[size].totalStock += b.current_quantity;
            if (b.cost_price) groups[size].costPrices.push(Number(b.cost_price));
            if (b.selling_price) groups[size].sellingPrices.push(Number(b.selling_price));
        });
        return Object.values(groups);
    }, [batches]);

    const formatPriceRange = (prices) => {
        if (prices.length === 0) return '—';
        const min = Math.min(...prices);
        const max = Math.max(...prices);
        if (min === max) return `${currencySymbol}${min.toFixed(2)}`;
        return `${currencySymbol}${min.toFixed(2)} - ${currencySymbol}${max.toFixed(2)}`;
    };

    const toggleSort = (field) => {
        if (sortField === field) setSortAsc(prev => !prev);
        else { setSortField(field); setSortAsc(true); }
    };

    const sorted = [...batches].sort((a, b) => {
        let va = a[sortField] ?? '';
        let vb = b[sortField] ?? '';
        if (typeof va === 'number') return sortAsc ? va - vb : vb - va;
        return sortAsc ? String(va).localeCompare(String(vb)) : String(vb).localeCompare(String(va));
    });

    const SortIcon = ({ field }) => (
        <span className="ml-1 inline-flex flex-col leading-none opacity-40">
            <ChevronDown size={10} className={sortField === field && !sortAsc ? 'opacity-100' : ''} />
        </span>
    );

    const handleDeleteBatch = async (batch) => {
        if (!window.confirm(`Are you sure you want to delete batch ${batch.stock_id}? This cannot be undone.`)) return;

        try {
            await deleteDocSync(doc(db, 'products', product.id, 'Stock_Batches', batch.id));
            success(`Batch ${batch.stock_id} deleted successfully.`);
        } catch (err) {
            console.error("Error deleting batch:", err);
            showError("Failed to delete stock batch.");
        }
    };

    if (!product) return null;

    return (
        <>
            <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
                <div className="bg-white rounded-3xl shadow-2xl w-full max-w-5xl flex flex-col max-h-[85vh] overflow-hidden">
                    {/* Header */}
                    <div className="flex items-start justify-between p-6 border-b border-gray-100 bg-gray-50/60 shrink-0">
                        <div>
                            <h2 className="text-xl font-bold text-gray-800">{product.name}</h2>
                            <div className="flex items-center gap-3 mt-1.5">
                                <span className="text-xs font-semibold text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                                    {product.category || 'Uncategorized'}
                                </span>
                                {product.master_barcode && (
                                    <span className="text-xs font-mono text-gray-500">
                                        Barcode: {product.master_barcode}
                                    </span>
                                )}
                                <span className="text-xs font-semibold text-purple-600 bg-purple-50 px-2 py-0.5 rounded border border-purple-100">
                                    Total: {totalStock} {product.unit_type || 'units'}
                                </span>
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            <button
                                onClick={() => { onClose(); onAddStock(product); }}
                                className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-green-700 bg-green-50 hover:bg-green-100 rounded-lg transition-colors border border-green-200"
                                title="Receive Stock"
                            >
                                <ArrowDownToLine size={16} />
                                <span className="hidden sm:inline">Receive</span>
                            </button>
                            {viewMode === 'history' ? (
                                <button
                                    onClick={() => { setViewMode('summary'); setHistoryFilterSize(null); }}
                                    className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors border border-gray-200"
                                    title="Back to Summary"
                                >
                                    <span className="hidden sm:inline">Back to Summary</span>
                                </button>
                            ) : (
                                <button
                                    onClick={() => { setViewMode('history'); setHistoryFilterSize(null); }}
                                    className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors border border-blue-200"
                                    title="Stock History"
                                >
                                    <span className="hidden sm:inline">Stock History</span>
                                </button>
                            )}
                            <button
                                onClick={() => setShowAlertSetup(true)}
                                className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-orange-600 bg-orange-50 hover:bg-orange-100 rounded-lg transition-colors border border-orange-200"
                                title="Set Size Alerts"
                            >
                                <Bell size={16} />
                                <span className="hidden sm:inline">Set Alerts</span>
                            </button>
                            <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-full transition-colors">
                                <X size={20} />
                            </button>
                        </div>
                    </div>

                    {/* Content Section */}
                    {viewMode === 'summary' ? (
                        <div className="flex-1 overflow-y-auto p-6 bg-gray-50/30">
                            {sizeGroups.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-16 text-gray-400">
                                    <Package size={40} className="mb-3 text-gray-200" />
                                    <p className="text-sm">No active stock available to summarize.</p>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                    {sizeGroups.map(group => (
                                        <div
                                            key={group.size}
                                            onClick={() => { setHistoryFilterSize(group.size === 'No Size' ? 'N/A' : group.size); setViewMode('history'); }}
                                            className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm hover:shadow-md hover:border-purple-300 transition-all cursor-pointer flex flex-col justify-between group"
                                        >
                                            <div className="flex justify-between items-start mb-4">
                                                <div className="h-12 w-12 rounded-full bg-purple-50 text-purple-700 flex items-center justify-center font-bold text-lg border border-purple-100 truncate">
                                                    {group.size}
                                                </div>
                                                <div className="text-right">
                                                    <h4 className="font-bold text-gray-900 text-2xl group-hover:text-purple-700 transition-colors">
                                                        {group.totalStock}
                                                    </h4>
                                                    <span className="text-xs font-semibold text-gray-400 uppercase tracking-widest">In Stock</span>
                                                </div>
                                            </div>
                                            <div className="space-y-2 bg-gray-50 p-3 rounded-xl border border-gray-100">
                                                <div className="flex justify-between text-sm">
                                                    <span className="text-gray-500">Cost</span>
                                                    <span className="font-medium text-gray-700">{formatPriceRange(group.costPrices)}</span>
                                                </div>
                                                <div className="flex justify-between text-sm">
                                                    <span className="text-gray-500">Selling</span>
                                                    <span className="font-bold text-gray-900">{formatPriceRange(group.sellingPrices)}</span>
                                                </div>
                                            </div>
                                            <div className="mt-4 text-center">
                                                <span className="text-xs font-bold text-purple-600 opacity-0 group-hover:opacity-100 transition-opacity">
                                                    View Batch History →
                                                </span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="flex-1 overflow-y-auto">
                            {(() => {
                                const historyBatches = historyFilterSize
                                    ? sorted.filter(b => (b.size || 'N/A') === historyFilterSize)
                                    : sorted;
                                return loading ? (
                                    <div className="flex justify-center items-center py-16 text-gray-400">
                                        <div className="animate-spin h-6 w-6 border-2 border-purple-400 rounded-full border-t-transparent mr-3" />
                                        Loading batches…
                                    </div>
                                ) : historyBatches.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center py-16 text-gray-400">
                                        <Package size={40} className="mb-3 text-gray-200" />
                                        <p className="text-sm">No stock batches found.</p>
                                    </div>
                                ) : (
                                    <table className="w-full text-left text-sm border-collapse">
                                        <thead className="sticky top-0 bg-gray-50 border-b border-gray-100 z-10">
                                            <tr className="text-xs uppercase text-gray-500 font-semibold tracking-wider">
                                                <th className="px-5 py-3 cursor-pointer select-none" onClick={() => toggleSort('stock_id')}>
                                                    Stock ID <SortIcon field="stock_id" />
                                                </th>
                                                <th className="px-5 py-3 cursor-pointer select-none" onClick={() => toggleSort('size')}>
                                                    Size <SortIcon field="size" />
                                                </th>
                                                <th className="px-5 py-3 cursor-pointer select-none" onClick={() => toggleSort('supplier')}>
                                                    Supplier <SortIcon field="supplier" />
                                                </th>
                                                <th className="px-5 py-3 cursor-pointer select-none" onClick={() => toggleSort('mfd')}>
                                                    MFD <SortIcon field="mfd" />
                                                </th>
                                                <th className="px-5 py-3 cursor-pointer select-none" onClick={() => toggleSort('exp')}>
                                                    EXP <SortIcon field="exp" />
                                                </th>
                                                <th className="px-5 py-3 cursor-pointer select-none text-right" onClick={() => toggleSort('cost_price')}>
                                                    Cost <SortIcon field="cost_price" />
                                                </th>
                                                <th className="px-5 py-3 cursor-pointer select-none text-right" onClick={() => toggleSort('selling_price')}>
                                                    Sell Price <SortIcon field="selling_price" />
                                                </th>
                                                <th className="px-5 py-3 cursor-pointer select-none text-center" onClick={() => toggleSort('current_quantity')}>
                                                    In Stock <SortIcon field="current_quantity" />
                                                </th>
                                                <th className="px-5 py-3 text-center">Initial</th>
                                                <th className="px-5 py-3"></th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-50">
                                            {historyBatches.map(batch => {
                                                const batchSize = batch.size || 'N/A';

                                                // Use size-specific alert if set, otherwise fallback to product.minStock, then 5
                                                const alertThreshold = (product.sizeAlerts && product.sizeAlerts[batchSize] !== undefined)
                                                    ? product.sizeAlerts[batchSize]
                                                    : (product.minStock || 5);

                                                const isLow = (batch.current_quantity || 0) <= alertThreshold;
                                                const isEmpty = (batch.current_quantity || 0) === 0;
                                                return (
                                                    <tr key={batch.id} className={`hover:bg-gray-50 transition-colors ${isEmpty ? 'opacity-40' : ''}`}>
                                                        <td className="px-5 py-3">
                                                            <span className="font-mono text-xs font-bold text-purple-700 bg-purple-50 px-2 py-1 rounded">
                                                                {batch.stock_id}
                                                            </span>
                                                        </td>
                                                        <td className="px-5 py-3">
                                                            {batch.size && batch.size !== 'N/A'
                                                                ? <span className="text-xs font-bold bg-gray-100 text-gray-600 px-2 py-0.5 rounded border border-gray-200">{batch.size}</span>
                                                                : <span className="text-gray-300 text-xs">—</span>
                                                            }
                                                        </td>
                                                        <td className="px-5 py-3 text-gray-600">{batch.supplier || '—'}</td>
                                                        <td className="px-5 py-3 text-gray-500">{batch.mfd || '—'}</td>
                                                        <td className="px-5 py-3">
                                                            <span className={`text-xs font-semibold ${batch.exp && new Date(batch.exp) < new Date() ? 'text-red-600 bg-red-50 px-2 py-0.5 rounded' : 'text-gray-600'}`}>
                                                                {batch.exp || '—'}
                                                            </span>
                                                        </td>
                                                        <td className="px-5 py-3 text-right text-gray-500">{currencySymbol}{Number(batch.cost_price).toFixed(2)}</td>
                                                        <td className="px-5 py-3 text-right font-semibold text-gray-800">{currencySymbol}{Number(batch.selling_price).toFixed(2)}</td>
                                                        <td className="px-5 py-3 text-center">
                                                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border
                                                                ${isEmpty ? 'bg-gray-100 text-gray-400 border-gray-200'
                                                                    : isLow ? 'bg-red-50 text-red-600 border-red-100'
                                                                        : 'bg-green-50 text-green-700 border-green-100'}`}
                                                            >
                                                                {isLow && !isEmpty && <AlertCircle size={11} />}
                                                                {batch.current_quantity ?? 0}
                                                            </span>
                                                        </td>
                                                        <td className="px-5 py-3 text-center text-gray-400 text-xs">{batch.initial_quantity ?? 0}</td>
                                                        <td className="px-5 py-3 text-right">
                                                            <div className="flex justify-end gap-2">
                                                                <button
                                                                    onClick={(e) => { e.stopPropagation(); setEditBatch(batch); }}
                                                                    className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                                                    title="Edit Batch"
                                                                >
                                                                    <Edit2 size={16} />
                                                                </button>
                                                                <button
                                                                    onClick={(e) => { e.stopPropagation(); handleDeleteBatch(batch); }}
                                                                    className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                                                                    title="Delete Batch"
                                                                >
                                                                    <Trash2 size={16} />
                                                                </button>
                                                                <button
                                                                    onClick={(e) => { e.stopPropagation(); setPrintBatch(batch); }}
                                                                    className="p-1.5 text-gray-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-colors"
                                                                    title="Print Barcode"
                                                                >
                                                                    <Printer size={15} />
                                                                </button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                );
                            })()}
                        </div>
                    )}

                    {/* Footer */}
                    <div className="px-6 py-3 border-t border-gray-100 bg-gray-50/60 flex justify-between items-center shrink-0 text-xs text-gray-500">
                        <span>{batches.length} batch{batches.length !== 1 ? 'es' : ''}</span>
                        <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded-lg transition-colors">
                            Close
                        </button>
                    </div>
                </div>
            </div>

            <PrintBarcodeModal isOpen={!!printBatch} onClose={() => setPrintBatch(null)} batch={printBatch} />

            <EditStockModal
                isOpen={!!editBatch}
                onClose={() => setEditBatch(null)}
                batch={editBatch}
                product={product}
            />

            <StockAlertSetupModal
                isOpen={showAlertSetup}
                onClose={() => setShowAlertSetup(false)}
                product={product}
                batches={batches}
            />
        </>
    );
};

// ─────────────────────────────────────────────
// Main ProductList Component
// ─────────────────────────────────────────────
const ProductList = ({ searchTerm = '', onEdit, scanTrigger = 0, onScanComplete }) => {
    const { currencySymbol } = useSettings();
    const { error: showError } = useToast();
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [activeBatches, setActiveBatches] = useState([]);
    const [selectedProduct, setSelectedProduct] = useState(null); // for popup
    const [addStockProduct, setAddStockProduct] = useState(null); // for direct AddStockModal

    // Fetch Products real-time
    useEffect(() => {
        const q = query(collection(db, "products"), orderBy("createdAt", "desc"));
        const unsub = onSnapshot(q, (snap) => {
            setProducts(snap.docs.map(d => ({ id: d.id, ...d.data() })));
            setLoading(false);
        }, err => { console.error(err); setLoading(false); });
        return () => unsub();
    }, []);

    // Fetch all batches for stock totals via collectionGroup
    useEffect(() => {
        const q2 = query(collectionGroup(db, 'Stock_Batches'));
        const unsub2 = onSnapshot(q2, snap => {
            setActiveBatches(snap.docs.map(d => ({
                id: d.id,
                productId: d.ref.parent.parent.id,
                ...d.data()
            })));
        });
        return () => unsub2();
    }, []);

    // Compute totals for each product
    const productsWithStock = products.map(p => {
        const pBatches = activeBatches.filter(b => b.productId === p.id);
        const totalStock = pBatches.reduce((sum, b) => sum + (b.current_quantity || 0), 0);
        const activeSorted = pBatches
            .filter(b => (b.current_quantity || 0) > 0)
            .sort((a, b) => (a.exp || '9999').localeCompare(b.exp || '9999'));
        const displayPrice = activeSorted.length > 0 ? activeSorted[0].selling_price : null;
        return { ...p, totalStock, displayPrice };
    });

    // ── Scan-to-open on inventory ──
    useEffect(() => {
        if (scanTrigger > 0 && searchTerm) {
            const term = searchTerm.trim().toLowerCase();

            // 1. Match by master barcode
            const matchByBarcode = productsWithStock.find(p =>
                (p.master_barcode && p.master_barcode.toLowerCase() === term) ||
                (p.barcode && p.barcode.toLowerCase() === term)
            );
            if (matchByBarcode) {
                setSelectedProduct(matchByBarcode);
                if (onScanComplete) onScanComplete();
                return;
            }

            // 2. Match by stock_id — find the parent product
            const matchedBatch = activeBatches.find(b => b.stock_id && b.stock_id.toLowerCase() === term);
            if (matchedBatch) {
                const parentProduct = productsWithStock.find(p => p.id === matchedBatch.productId);
                if (parentProduct) {
                    setSelectedProduct(parentProduct);
                    if (onScanComplete) onScanComplete();
                    return;
                }
            }

            if (onScanComplete) onScanComplete();
        }
    }, [scanTrigger]);

    const handleDelete = async (id) => {
        const hasBatches = activeBatches.some(batch => batch.productId === id);
        if (hasBatches) {
            showError("This product has stock batches. Please delete all stock batches first, then try deleting the product again.");
            return;
        }

        if (!window.confirm("Delete this master product?")) return;

        try {
            await deleteDocSync(doc(db, "products", id));
        } catch (e) {
            console.error(e);
            showError("Failed to delete product.");
        }
    };

    const filteredProducts = productsWithStock.filter(p => {
        const term = searchTerm.toLowerCase();
        return (
            p.name?.toLowerCase().includes(term) ||
            p.master_barcode?.includes(searchTerm) ||
            p.barcode?.includes(searchTerm) ||
            p.category?.toLowerCase().includes(term)
        );
    });

    return (
        <div className="h-full flex flex-col">
            <div className="flex-1 bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden flex flex-col pt-2">
                <div className="overflow-x-auto overflow-y-auto h-full">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-gray-50 border-b border-gray-100 text-xs uppercase text-gray-500 font-semibold tracking-wider sticky top-0 z-10">
                                <th className="px-6 py-4">Product Name</th>
                                <th className="px-6 py-4">Master Barcode</th>
                                <th className="px-6 py-4">Category</th>
                                <th className="px-6 py-4">Unit</th>
                                <th className="px-6 py-4 text-right">Active Price</th>
                                <th className="px-6 py-4 text-center">Total Stock</th>
                                <th className="px-6 py-4 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                            {loading ? (
                                <tr>
                                    <td colSpan="7" className="px-6 py-12 text-center text-gray-400">
                                        <div className="flex justify-center items-center gap-2">
                                            <div className="animate-spin h-5 w-5 border-2 border-purple-400 rounded-full border-t-transparent" />
                                            Loading inventory…
                                        </div>
                                    </td>
                                </tr>
                            ) : filteredProducts.length === 0 ? (
                                <tr>
                                    <td colSpan="7" className="px-6 py-12 text-center text-gray-400">
                                        <div className="flex flex-col items-center gap-2">
                                            <Package size={44} className="text-gray-200" />
                                            <p>No products found</p>
                                            {searchTerm && <p className="text-xs">Try adjusting your search</p>}
                                        </div>
                                    </td>
                                </tr>
                            ) : filteredProducts.map(product => (
                                <tr
                                    key={product.id}
                                    className="hover:bg-purple-50/30 transition-colors group cursor-pointer"
                                    onClick={() => setSelectedProduct(product)}
                                >
                                    <td className="px-6 py-4">
                                        <span className="font-medium text-gray-900 group-hover:text-purple-700 transition-colors">
                                            {product.name}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 font-mono text-sm text-gray-500">
                                        {product.master_barcode || product.barcode || '—'}
                                    </td>
                                    <td className="px-6 py-4">
                                        <span className="px-2 py-1 bg-gray-100 text-gray-600 rounded-md text-xs font-medium">
                                            {product.category || 'Uncategorized'}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-xs text-gray-500 capitalize">
                                        {product.unit_type || '—'}
                                    </td>
                                    <td className="px-6 py-4 text-right font-medium text-gray-800">
                                        {product.displayPrice != null
                                            ? `${currencySymbol}${Number(product.displayPrice).toFixed(2)}`
                                            : <span className="text-gray-300 text-xs">No stock</span>
                                        }
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border
                                            ${product.totalStock <= (product.minStock || 5)
                                                ? 'bg-red-50 text-red-700 border-red-100'
                                                : 'bg-green-50 text-green-700 border-green-100'
                                            }`}
                                        >
                                            {product.totalStock <= (product.minStock || 5) && <AlertCircle size={12} />}
                                            {product.totalStock} {product.unit_type || 'units'}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-right" onClick={e => e.stopPropagation()}>
                                        <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <button
                                                onClick={() => setAddStockProduct(product)}
                                                className="p-1.5 text-green-600 hover:bg-green-50 rounded-lg transition-colors"
                                                title="Receive Stock"
                                            >
                                                <ArrowDownToLine size={16} />
                                            </button>
                                            <button
                                                onClick={() => onEdit(product)}
                                                className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                                title="Edit"
                                            >
                                                <Edit2 size={16} />
                                            </button>
                                            <button
                                                onClick={() => handleDelete(product.id)}
                                                className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                                                title="Delete"
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Stock Details Popup */}
            {selectedProduct && (
                <StockDetailsModal
                    product={selectedProduct}
                    onClose={() => setSelectedProduct(null)}
                    onAddStock={(prod) => setAddStockProduct(prod)}
                />
            )}

            {/* Direct Add Stock Modal */}
            <AddStockModal
                isOpen={!!addStockProduct}
                onClose={() => setAddStockProduct(null)}
                initialProduct={addStockProduct}
            />
        </div>
    );
};

export default ProductList;
