import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { collection, collectionGroup, getDocs, query } from 'firebase/firestore';
import { db } from '../../../db/firebase';
import { LineChart, ArrowLeft, ArrowDownToLine, TrendingUp, AlertTriangle, AlertCircle, Loader, DollarSign, Package, CheckCircle2, Plus, X, Search } from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, PieChart, Pie, Legend
} from 'recharts';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useToast } from '../../context/ToastContext';

export default function StockInsights({ onBack }) {
    const { currencySymbol } = useSettings();
    const { success, error: showError } = useToast();   
    const [loading, setLoading] = useState(true);

    // Modals state
    const [showLowStockModal, setShowLowStockModal] = useState(false);
    const [showExpiryModal, setShowExpiryModal] = useState(false);

    // Raw Data
    const [masterProducts, setMasterProducts] = useState({});
    const [allBatches, setAllBatches] = useState([]);

    // Product Search/Filter
    const [selectedProductId, setSelectedProductId] = useState(null);
    const [productQuery, setProductQuery] = useState('');
    const [showSearchDropdown, setShowSearchDropdown] = useState(false);
    const searchRef = React.useRef(null);

    useEffect(() => {
        let isMounted = true;

        async function fetchInsightData() {
            setLoading(true);
            try {
                // 1. Fetch all Master Products to get names, categories, minStocks
                const prodSnap = await getDocs(collection(db, 'products'));
                const prodMap = {};
                prodSnap.forEach(doc => {
                    prodMap[doc.id] = { id: doc.id, ...doc.data() };
                });

                // 2. Fetch ALL Stock_Batches globally
                const batchesSnap = await getDocs(collectionGroup(db, 'Stock_Batches'));
                const loadedBatches = batchesSnap.docs.map(doc => {
                    // Ref path: products/{productId}/Stock_Batches/{batchId}
                    const productId = doc.ref.parent.parent.id;
                    return {
                        id: doc.id,
                        productId,
                        ...doc.data()
                    };
                });

                if (isMounted) {
                    setMasterProducts(prodMap);
                    setAllBatches(loadedBatches);
                    // Broadcast products to header search bar in Home.jsx
                    window.dispatchEvent(new CustomEvent('insights-products-ready', {
                        detail: { products: Object.values(prodMap) }
                    }));
                }
            } catch (err) {
                console.error("Error fetching BI Data:", err);
                if (isMounted) showError("Failed to load inventory insights.");
            } finally {
                if (isMounted) setLoading(false);
            }
        }

        fetchInsightData();
        return () => { isMounted = false; };
    }, []);

    // Re-broadcast products when Home.jsx requests them (handles race condition on tab switch)
    useEffect(() => {
        const handleRequest = () => {
            const products = Object.values(masterProducts);
            if (products.length > 0) {
                window.dispatchEvent(new CustomEvent('insights-products-ready', {
                    detail: { products }
                }));
            }
        };
        window.addEventListener('request-insights-products', handleRequest);
        return () => window.removeEventListener('request-insights-products', handleRequest);
    }, [masterProducts]);

    // ---- Product Filter Helpers ----
    // Note: The search bar UI lives in Home.jsx (header). productList / filteredProductList
    // were moved there. productQuery / showSearchDropdown states are kept only to receive
    // the 'set-insights-product' event and are not used for rendering here.

    const selectedProduct = selectedProductId ? masterProducts[selectedProductId] : null;

    // Batches to aggregate from (all or filtered to one product)
    const batchesToAggregate = useMemo(() => {
        if (!selectedProductId) return allBatches;
        return allBatches.filter(b => b.productId === selectedProductId);
    }, [allBatches, selectedProductId]);

    // Listen for product search selection from Home.jsx header
    useEffect(() => {
        const handleSet = (e) => {
            setSelectedProductId(e.detail.productId);
            setProductQuery(e.detail.productName);
            setShowSearchDropdown(false);
        };
        const handleClear = () => {
            setSelectedProductId(null);
            setProductQuery('');
            setShowSearchDropdown(false);
        };
        window.addEventListener('set-insights-product', handleSet);
        window.addEventListener('clear-insights-product', handleClear);
        return () => {
            window.removeEventListener('set-insights-product', handleSet);
            window.removeEventListener('clear-insights-product', handleClear);
        };
    }, []);

    // --- AGGREGATION & METRICS (useMemo) ---
    const insights = useMemo(() => {
        let totalInvValue = 0;
        let potentialRevenue = 0;
        const expiryList = [];
        const lowStockList = [];
        let outOfStockCount = 0;

        const now = new Date();
        const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;
        const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;

        // Group batches by product
        const batchesByProduct = {};

        // Supplier Share Data
        const supplierTotals = {};

        allBatches.forEach(batch => {
            if (selectedProductId && batch.productId !== selectedProductId) return;
            const qty = batch.current_quantity || 0;
            const cost = batch.cost_price || 0;
            const sell = batch.selling_price || 0;
            const parentProd = masterProducts[batch.productId] || { name: 'Unknown' };

            if (!batchesByProduct[batch.productId]) {
                batchesByProduct[batch.productId] = { parentProd, batches: [], totalQty: 0 };
            }
            batchesByProduct[batch.productId].batches.push(batch);
            batchesByProduct[batch.productId].totalQty += qty;

            if (qty > 0) {
                const batchCostVal = qty * cost;
                totalInvValue += batchCostVal;
                potentialRevenue += (qty * sell);

                // Supplier Tracking
                const supName = batch.supplier || 'Unknown';
                supplierTotals[supName] = (supplierTotals[supName] || 0) + batchCostVal;

                // Expiry Tracking
                if (batch.exp) {
                    const expDate = new Date(batch.exp);
                    const diffTime = expDate - now;
                    if (diffTime <= THIRTY_DAYS && diffTime >= -THIRTY_DAYS) { // Include up to 30 days past due just in case
                        expiryList.push({
                            ...batch,
                            productName: parentProd.name,
                            daysToExpire: Math.ceil(diffTime / (1000 * 60 * 60 * 24)),
                            lossValue: batchCostVal
                        });
                    }
                }
            }
        });

        // Fast Movers: Calculate Turnover Rate
        const turnoverList = [];
        allBatches.forEach(batch => {
            if (selectedProductId && batch.productId !== selectedProductId) return;
            const initial = batch.initial_quantity || 0;
            const current = Math.max(0, batch.current_quantity || 0); // avoid weird negatives
            if (initial > 0 && current < initial) {
                const sold = initial - current;
                const rate = (sold / initial) * 100;
                // Only consider it a fast mover if it's actually moving a decent volume or is old enough
                turnoverList.push({
                    name: `${masterProducts[batch.productId]?.name || 'Unknown'} (${batch.size || 'N/A'})`,
                    stock_id: batch.stock_id,
                    sold,
                    rate
                });
            }
        });
        turnoverList.sort((a, b) => b.rate - a.rate);
        const topFastMovers = turnoverList.slice(0, 5);

        // Map supplier share to pie chart format
        const supplierPieData = Object.keys(supplierTotals)
            .map(key => ({ name: key, value: supplierTotals[key] }))
            .sort((a, b) => b.value - a.value)
            .slice(0, 4); // Take top 4 suppliers

        // Bundle the rest into "Other"
        const top4Vals = supplierPieData.map(d => d.value).reduce((a, b) => a + b, 0);
        const otherVal = Object.values(supplierTotals).reduce((a, b) => a + b, 0) - top4Vals;
        if (otherVal > 0) supplierPieData.push({ name: 'Other', value: otherVal });

        // Calculate Low Stock Alerts (using size-specific thresholds)
        let lowStockCount = 0;

        Object.keys(masterProducts).forEach(pid => {
            if (selectedProductId && pid !== selectedProductId) return;
            const product = masterProducts[pid];
            const pBatches = batchesByProduct[pid]?.batches || [];

            // If the product has no batches at all, it's out of stock (essentially low)
            if (pBatches.length === 0) {
                lowStockCount++;
                return;
            }

            // Figure out the current stock level per size
            const sizeTotals = {};
            pBatches.forEach(b => {
                const sName = b.size || 'N/A';
                sizeTotals[sName] = (sizeTotals[sName] || 0) + (b.current_quantity || 0);
            });

            // Check each size against its specific alert threshold
            let isLow = false;
            Object.keys(sizeTotals).forEach(sName => {
                const qty = sizeTotals[sName];
                const threshold = (product.sizeAlerts && product.sizeAlerts[sName] !== undefined)
                    ? product.sizeAlerts[sName]
                    : (product.minStock || 5);

                if (qty <= threshold) {
                    isLow = true;
                    lowStockList.push({
                        productName: product.name,
                        size: sName,
                        currentQuantity: qty,
                        threshold: threshold,
                        isOutOfStock: qty === 0
                    });
                }
            });

            if (isLow) {
                outOfStockCount++; // Keeping historic variable name but tracks products with AT LEAST ONE low size
            }
        });

        // Sort expiry list by closest expiry
        expiryList.sort((a, b) => a.daysToExpire - b.daysToExpire);

        return {
            totalInvValue,
            potentialRevenue,
            expectedProfit: potentialRevenue - totalInvValue,
            expiryList,
            lowStockList,
            outOfStockCount,
            topFastMovers,
            supplierPieData,
        };
    }, [allBatches, masterProducts, selectedProductId]);

    const handleExportPDF = useCallback(() => {
        const doc = new jsPDF();

        // Header
        doc.setFontSize(20);
        doc.text("Stock Valuation & Intelligence Report", 14, 22);
        doc.setFontSize(11);
        doc.setTextColor(100);
        doc.text(`Generated on: ${new Date().toLocaleDateString()} at ${new Date().toLocaleTimeString()}`, 14, 30);

        // Key Metrics Summary
        doc.autoTable({
            startY: 40,
            head: [['Metric', 'Value']],
            body: [
                ['Total Inventory Cost Value', `${currencySymbol}${insights.totalInvValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`],
                ['Potential Revenue Value', `${currencySymbol}${insights.potentialRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`],
                ['Expected Profit Margin', `${currencySymbol}${insights.expectedProfit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`],
                ['Items At Risk (<30 days expiry)', `${insights.expiryList.length} batches`],
                ['Low Stock Alerts', `${insights.outOfStockCount} products`],
            ],
            theme: 'grid',
            headStyles: { fillColor: [139, 92, 246] }, // Purple
            styles: { fontSize: 10 }
        });

        const currentY = doc.lastAutoTable.finalY + 15;

        // Expiry Risks
        doc.setFontSize(14);
        doc.setTextColor(30);
        doc.text("High-Risk Expiry Batches (< 30 days)", 14, currentY);

        if (insights.expiryList.length > 0) {
            const tableData = insights.expiryList.map(batch => [
                batch.stock_id,
                `${batch.productName} (${batch.size})`,
                batch.current_quantity,
                batch.exp,
                `${batch.daysToExpire} days`,
                `${currencySymbol}${batch.lossValue.toLocaleString(undefined, { minimumFractionDigits: 2 })}`
            ]);

            doc.autoTable({
                startY: currentY + 6,
                head: [['Stock ID', 'Product', 'Qty', 'Expiry Date', 'Days Left', 'Potential Loss']],
                body: tableData,
                theme: 'striped',
                headStyles: { fillColor: [249, 115, 22] }, // Orange alert color
                styles: { fontSize: 9 }
            });
        } else {
            doc.setFontSize(10);
            doc.setTextColor(150);
            doc.text("No active batches are expiring within 30 days.", 14, currentY + 8);
        }

        doc.save(`Stock_Report_${new Date().toISOString().split('T')[0]}.pdf`);
        success('PDF Report generated successfully');
    }, [insights, currencySymbol, success]);

    // Listen for custom export event from Home.jsx
    useEffect(() => {
        const handleCustomExport = () => {
            handleExportPDF();
        };

        window.addEventListener('export-stock-insights', handleCustomExport);
        return () => {
            window.removeEventListener('export-stock-insights', handleCustomExport);
        };
    }, [handleExportPDF]);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-full text-gray-500">
                <Loader className="animate-spin mb-4" size={32} />
                <p>Crunching numbers across your inventory...</p>
            </div>
        );
    }

    return (
        <div className="flex flex-col h-full bg-slate-50 relative p-6 overflow-y-auto w-full absolute inset-0 rounded-2xl">

            {/* Product Filter Banner */}
            {selectedProduct && (
                <div className="mb-4 shrink-0 flex items-center justify-between bg-indigo-50 border border-indigo-200 rounded-xl px-4 py-2">
                    <div className="flex items-center gap-2">
                        <Package size={16} className="text-indigo-600" />
                        <span className="text-sm font-semibold text-indigo-800">
                            Viewing insights for: <span className="font-bold">{selectedProduct.name}</span>
                        </span>
                        {selectedProduct.master_barcode && (
                            <span className="text-xs font-mono bg-indigo-100 text-indigo-600 px-2 py-0.5 rounded border border-indigo-200">{selectedProduct.master_barcode}</span>
                        )}
                    </div>
                    <button
                        onClick={() => {
                            setSelectedProductId(null);
                            setProductQuery('');
                            window.dispatchEvent(new CustomEvent('clear-insights-product'));
                        }}
                        className="flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-red-600 transition-colors"
                    >
                        <X size={14} /> Clear Filter
                    </button>
                </div>
            )}

            {/* Top Metrics Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8 shrink-0">
                <MetricCard
                    title="Total Stock Value"
                    value={`${currencySymbol}${insights.totalInvValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                    icon={<DollarSign size={20} className="text-blue-600" />}
                    bgColor="bg-blue-50"
                />
                <MetricCard
                    title="Expected Profit"
                    value={`${currencySymbol}${insights.expectedProfit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                    icon={<TrendingUp size={20} className="text-green-600" />}
                    bgColor="bg-green-50"
                />
                <MetricCard
                    title="Items at Risk (Expiry < 30 days)"
                    value={insights.expiryList.length}
                    subtext={`Potential Loss: ${currencySymbol}${insights.expiryList.reduce((sum, b) => sum + b.lossValue, 0).toLocaleString()}`}
                    icon={<AlertTriangle size={20} className="text-orange-600" />}
                    bgColor="bg-orange-50"
                    isAlert={insights.expiryList.length > 0}
                    onClick={() => insights.expiryList.length > 0 && setShowExpiryModal(true)}
                    clickable={insights.expiryList.length > 0}
                />
                <MetricCard
                    title="Low Stock Alerts"
                    value={insights.outOfStockCount}
                    subtext={`${insights.lowStockList.length} specific sizes need attention.`}
                    icon={<Package size={20} className="text-red-600" />}
                    bgColor="bg-red-50"
                    isAlert={insights.outOfStockCount > 0}
                    onClick={() => insights.outOfStockCount > 0 && setShowLowStockModal(true)}
                    clickable={insights.outOfStockCount > 0}
                />
            </div>

            {/* Charts Row */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8 shrink-0">

                {/* Fast Movers Chart */}
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 lg:col-span-2">
                    <h3 className="font-bold text-gray-800 mb-6 flex items-center gap-2">
                        <TrendingUp size={18} className="text-purple-600" />
                        Top 5 Fast-Mover Batches (Turnover %)
                    </h3>
                    <div className="h-64">
                        {insights.topFastMovers.length > 0 ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={insights.topFastMovers}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                                    <XAxis dataKey="name" tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
                                    <YAxis tick={{ fontSize: 12 }} tickLine={false} axisLine={false} tickFormatter={(val) => `${Math.round(val)}%`} />
                                    <Tooltip
                                        cursor={{ fill: '#F3F4F6' }}
                                        contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                                    />
                                    <Bar dataKey="rate" name="Turnover Rate" radius={[4, 4, 0, 0]}>
                                        {insights.topFastMovers.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={index === 0 ? '#8B5CF6' : '#C4B5FD'} />
                                        ))}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="h-full flex items-center justify-center text-gray-400 text-sm">Not enough sales data yet</div>
                        )}
                    </div>
                </div>

                {/* Supplier Share */}
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex flex-col">
                    <h3 className="font-bold text-gray-800 mb-2 flex items-center gap-2">
                        <PieChart size={18} className="text-blue-600" />
                        Cost Breakdown by Supplier
                    </h3>
                    <div className="flex-1 min-h-[240px]">
                        {insights.supplierPieData.length > 0 ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={insights.supplierPieData}
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={60}
                                        outerRadius={80}
                                        paddingAngle={5}
                                        dataKey="value"
                                    >
                                        {insights.supplierPieData.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={['#3B82F6', '#10B981', '#F59E0B', '#F43F5E', '#8B5CF6', '#64748B'][index % 6]} />
                                        ))}
                                    </Pie>
                                    <Tooltip formatter={(value) => `${currencySymbol}${Number(value).toLocaleString(undefined, { minimumFractionDigits: 0 })}`} />
                                    <Legend verticalAlign="bottom" height={36} iconType="circle" />
                                </PieChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="h-full flex items-center justify-center text-gray-400 text-sm">No supplier data</div>
                        )}
                    </div>
                </div>
            </div>

            {/* Expiry Risk Table */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden shrink-0">
                <div className="p-5 border-b border-gray-100 bg-gray-50/50 flex items-center justify-between">
                    <h3 className="font-bold text-gray-800 flex items-center gap-2">
                        <AlertTriangle size={18} className="text-orange-500" />
                        Expiry Risk Warning (&lt; 30 Days)
                    </h3>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-white border-b border-gray-100 text-xs uppercase text-gray-500 font-semibold tracking-wider">
                                <th className="px-6 py-4">Stock ID</th>
                                <th className="px-6 py-4">Product</th>
                                <th className="px-6 py-4">Quantity</th>
                                <th className="px-6 py-4">Expiry Date</th>
                                <th className="px-6 py-4">Days Left</th>
                                <th className="px-6 py-4 text-right">Potential Loss</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                            {insights.expiryList.length === 0 ? (
                                <tr>
                                    <td colSpan="6" className="px-6 py-12 text-center text-gray-500">
                                        <div className="flex flex-col items-center justify-center gap-2">
                                            <CheckCircle2 size={32} className="text-green-500 mb-2" />
                                            <p className="font-medium text-gray-700">All clear!</p>
                                            <p className="text-sm">No active stock batches are expiring within the next 30 days.</p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                insights.expiryList.map(batch => {
                                    const isCritical = batch.daysToExpire <= 7;
                                    return (
                                        <tr key={batch.id} className={`hover:bg-gray-50 transition-colors ${isCritical ? 'bg-red-50/20' : ''}`}>
                                            <td className="px-6 py-4">
                                                <span className="font-mono text-xs font-bold text-gray-700 bg-gray-100 px-2 py-1 rounded">
                                                    {batch.stock_id}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4">
                                                <div className="font-medium text-gray-900">{batch.productName}</div>
                                                <div className="text-xs text-gray-500">{batch.size}</div>
                                            </td>
                                            <td className="px-6 py-4 font-semibold text-gray-700">{batch.current_quantity}</td>
                                            <td className="px-6 py-4 text-gray-600">{batch.exp}</td>
                                            <td className="px-6 py-4">
                                                <span className={`inline-flex px-2 py-0.5 rounded text-xs font-bold ${isCritical ? 'bg-red-100 text-red-700' : 'bg-orange-100 text-orange-700'}`}>
                                                    {batch.daysToExpire} days
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 text-right font-medium text-gray-800">
                                                {currencySymbol}{batch.lossValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Bottom spacer */}
            <div className="h-10 shrink-0"></div>

            {/* Modals */}
            {showLowStockModal && (
                <LowStockDetailsModal
                    lowStockList={insights.lowStockList}
                    onClose={() => setShowLowStockModal(false)}
                />
            )}

            {showExpiryModal && (
                <ExpiryRiskDetailsModal
                    expiryList={insights.expiryList}
                    currencySymbol={currencySymbol}
                    onClose={() => setShowExpiryModal(false)}
                />
            )}
        </div>
    );
}

// Simple internal MetricCard component
function MetricCard({ title, value, subtext, icon, bgColor, isAlert, onClick, clickable }) {
    return (
        <div
            onClick={onClick}
            className={`p-6 bg-white rounded-2xl shadow-sm border transition-all ${isAlert ? 'border-red-200' : 'border-gray-100'} ${clickable ? 'cursor-pointer hover:shadow-md hover:border-purple-300' : ''}`}
        >
            <div className="flex justify-between items-start mb-4">
                <div className={`p-3 rounded-xl ${bgColor}`}>
                    {icon}
                </div>
            </div>
            <div>
                <h3 className="text-sm font-semibold text-gray-500 mb-1">{title}</h3>
                <div className="text-2xl font-bold text-gray-900 tracking-tight">{value}</div>
                {subtext && <div className="text-xs font-medium text-gray-500 mt-2">{subtext}</div>}
            </div>
        </div>
    );
}

// Low Stock Details Modal
function LowStockDetailsModal({ lowStockList, onClose }) {
    return (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl flex flex-col max-h-[85vh] overflow-hidden">
                <div className="flex items-center justify-between p-6 border-b border-gray-100 bg-red-50/30">
                    <div>
                        <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                            <Package className="text-red-500" />
                            Low Stock Alerts
                        </h2>
                        <p className="text-sm text-gray-500 mt-1">Products and specific sizes that have fallen below their minimum thresholds.</p>
                    </div>
                    <button onClick={onClose} className="p-2 text-gray-400 hover:bg-gray-100 rounded-full transition-colors">
                        <X size={20} />
                    </button>
                </div>
                <div className="flex-1 overflow-y-auto p-6">
                    <table className="w-full text-left border-collapse text-sm">
                        <thead>
                            <tr className="border-b border-gray-200 text-gray-500 uppercase tracking-wider text-xs">
                                <th className="pb-3 text-left font-semibold">Product Name</th>
                                <th className="pb-3 text-left font-semibold">Size Variant</th>
                                <th className="pb-3 text-center font-semibold">Current Qty</th>
                                <th className="pb-3 text-center font-semibold">Alert Threshold</th>
                                <th className="pb-3 text-center font-semibold">Status</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {lowStockList.map((item, idx) => (
                                <tr key={idx} className="hover:bg-gray-50/50 transition-colors">
                                    <td className="py-3 font-medium text-gray-900">{item.productName}</td>
                                    <td className="py-3">
                                        <span className="font-semibold bg-gray-100 text-gray-700 px-2 py-0.5 rounded text-xs border border-gray-200">
                                            {item.size}
                                        </span>
                                    </td>
                                    <td className="py-3 text-center font-bold text-gray-900">{item.currentQuantity}</td>
                                    <td className="py-3 text-center text-gray-500">{item.threshold}</td>
                                    <td className="py-3 text-center">
                                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-bold ${item.isOutOfStock ? 'bg-red-100 text-red-700' : 'bg-orange-100 text-orange-700'}`}>
                                            {item.isOutOfStock ? 'Out of Stock' : 'Low Stock'}
                                        </span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}

// Expiry Risk Details Modal
function ExpiryRiskDetailsModal({ expiryList, currencySymbol, onClose }) {
    return (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-5xl flex flex-col max-h-[85vh] overflow-hidden">
                <div className="flex items-center justify-between p-6 border-b border-gray-100 bg-orange-50/30">
                    <div>
                        <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                            <AlertTriangle className="text-orange-500" />
                            Expiry Risk Warning (&lt; 30 Days)
                        </h2>
                        <p className="text-sm text-gray-500 mt-1">Specific batches that are nearing their expiration date.</p>
                    </div>
                    <button onClick={onClose} className="p-2 text-gray-400 hover:bg-gray-100 rounded-full transition-colors">
                        <X size={20} />
                    </button>
                </div>
                <div className="flex-1 overflow-y-auto p-6">
                    <table className="w-full text-left border-collapse text-sm">
                        <thead>
                            <tr className="border-b border-gray-200 text-gray-500 uppercase tracking-wider text-xs">
                                <th className="pb-3 text-left font-semibold">Stock ID</th>
                                <th className="pb-3 text-left font-semibold">Product & Size</th>
                                <th className="pb-3 text-center font-semibold">Quantity</th>
                                <th className="pb-3 text-left font-semibold">Expiry Date</th>
                                <th className="pb-3 text-center font-semibold">Days Left</th>
                                <th className="pb-3 text-right font-semibold">Potential Loss</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {expiryList.map((batch, idx) => {
                                const isCritical = batch.daysToExpire <= 7;
                                return (
                                    <tr key={idx} className={`hover:bg-gray-50/50 transition-colors ${isCritical ? 'bg-red-50/10' : ''}`}>
                                        <td className="py-3">
                                            <span className="font-mono text-xs font-bold text-gray-700 bg-gray-100 px-2 py-1 rounded">
                                                {batch.stock_id}
                                            </span>
                                        </td>
                                        <td className="py-3">
                                            <div className="font-medium text-gray-900">{batch.productName}</div>
                                            <div className="text-xs text-gray-500">{batch.size}</div>
                                        </td>
                                        <td className="py-3 text-center font-semibold text-gray-700">{batch.current_quantity}</td>
                                        <td className="py-3 text-gray-600">{batch.exp}</td>
                                        <td className="py-3 text-center">
                                            <span className={`inline-flex px-2 py-0.5 rounded text-xs font-bold ${isCritical ? 'bg-red-100 text-red-700' : 'bg-orange-100 text-orange-700'}`}>
                                                {batch.daysToExpire} days
                                            </span>
                                        </td>
                                        <td className="py-3 text-right font-medium text-gray-800">
                                            {currencySymbol}{batch.lossValue.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
