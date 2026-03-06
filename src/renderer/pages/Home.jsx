import React, { useState, useEffect, useRef } from 'react';
import Sidebar from '../components/layout/Sidebar';
import ProductList from '../components/inventory/ProductList';
import POSInterface from '../components/pos/POSInterface';
import SalesReports from '../components/reports/SalesReports';
import DashboardOverview from '../components/dashboard/DashboardOverview';
import Settings from '../components/settings/Settings';
import SalesAnalytics from '../components/pos/SalesAnalytics';
import { Wifi, WifiOff, User, Bike, ShoppingBag, Globe, FileText, Clock, Search, Activity, Plus, Layers, Ruler, Truck, ArrowDownToLine, LineChart, ArrowLeft, TrendingUp, LayoutDashboard, Receipt, Package, BarChart3, Settings as SettingsIcon, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

// Inventory Modals
import ProductActionModal from '../components/inventory/ProductActionModal';
import AddStockModal from '../components/inventory/AddStockModal';
import CategoryManager from '../components/inventory/CategoryManager';
import SupplierManager from '../components/inventory/SupplierManager';
import SizeManager from '../components/inventory/SizeManager';
import StockInsights from '../components/inventory/StockInsights';

const Home = () => {
    const [activeTab, setActiveTab] = useState('dashboard');
    const [orderType, setOrderType] = useState('walk-in');
    const [searchTerm, setSearchTerm] = useState('');

    // Scanner States
    const searchInputRef = useRef(null);
    const [scanTrigger, setScanTrigger] = useState(0);

    // Stock Insights Product Search
    const [insightsQuery, setInsightsQuery] = useState('');
    const [insightsDropdownOpen, setInsightsDropdownOpen] = useState(false);
    const [insightsAllProducts, setInsightsAllProducts] = useState([]);
    const [selectedInsightsProduct, setSelectedInsightsProduct] = useState(null);
    const insightsSearchRef = useRef(null);

    // Load products for insights search
    useEffect(() => {
        // Always listen for products - no tab gate - to avoid the race condition where
        // StockInsights fires the event before this listener gets registered.
        const handleProductsReady = (e) => setInsightsAllProducts(e.detail.products || []);
        window.addEventListener('insights-products-ready', handleProductsReady);
        return () => window.removeEventListener('insights-products-ready', handleProductsReady);
    }, []);

    // When switching TO stock-insights, ask StockInsights to re-broadcast its already-loaded products.
    // This handles the case where the data was already fetched before the listener above was ready.
    useEffect(() => {
        if (activeTab === 'stock-insights') {
            // Small delay to ensure StockInsights has mounted and registered its own listener
            const timer = setTimeout(() => {
                window.dispatchEvent(new CustomEvent('request-insights-products'));
            }, 50);
            return () => clearTimeout(timer);
        }
    }, [activeTab]);

    // Close dropdown when clicking outside
    useEffect(() => {
        const handleClick = (e) => {
            if (insightsSearchRef.current && !insightsSearchRef.current.contains(e.target)) {
                setInsightsDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClick);
        return () => document.removeEventListener('mousedown', handleClick);
    }, []);

    const filteredInsightsProducts = insightsAllProducts.filter(p => {
        const q = insightsQuery.toLowerCase();
        const nameMatch = (p.name || '').toLowerCase().includes(q);
        const barcodeMatch = (p.master_barcode || '').includes(insightsQuery);
        return nameMatch || barcodeMatch;
    });

    const clearInsightsSearch = () => {
        setInsightsQuery('');
        setSelectedInsightsProduct(null);
        setInsightsDropdownOpen(false);
        window.dispatchEvent(new CustomEvent('clear-insights-product'));
    };

    const selectInsightsProduct = (product) => {
        setSelectedInsightsProduct(product);
        setInsightsQuery(product.name);
        setInsightsDropdownOpen(false);
        window.dispatchEvent(new CustomEvent('set-insights-product', {
            detail: { productId: product.id, productName: product.name }
        }));
    };

    // Modal States for POS (Lifted up to share header space)
    const [isHeldOrdersOpen, setIsHeldOrdersOpen] = useState(false);
    const [isHistoryOpen, setIsHistoryOpen] = useState(false);

    // Modal States for Inventory (Lifted up to share header space)
    const [isProductModalOpen, setIsProductModalOpen] = useState(false);
    const [isAddStockOpen, setIsAddStockOpen] = useState(false);
    const [productToEdit, setProductToEdit] = useState(null);
    const [isCategoryOpen, setIsCategoryOpen] = useState(false);
    const [isSupplierOpen, setIsSupplierOpen] = useState(false);
    const [isSizeOpen, setIsSizeOpen] = useState(false);

    // Network Status State
    const [isOnline, setIsOnline] = useState(navigator.onLine);
    const [showTempText, setShowTempText] = useState(false);
    const [isHovering, setIsHovering] = useState(false);

    useEffect(() => {
        const handleOnline = () => {
            setIsOnline(true);
            setShowTempText(true);
            setTimeout(() => setShowTempText(false), 3000);
        };
        const handleOffline = () => {
            setIsOnline(false);
            setShowTempText(false);
        };

        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);

        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, []);

    const showStatusText = !isOnline || showTempText || isHovering;

    return (
        <div className="flex h-screen bg-gray-50 overflow-hidden">
            {/* Left Navigation */}
            <Sidebar activeTab={activeTab} onTabChange={setActiveTab} />

            {/* Main Content Area */}
            <main className="flex-1 p-3 md:p-8 relative flex flex-col overflow-hidden pb-16 md:pb-0">
                {/* Header / Top Bar */}
                <header className="mb-4 flex flex-wrap justify-between items-center gap-2 w-full md:h-16">
                    {activeTab === 'stock-insights' ? (
                        <div className="flex items-center gap-4 shrink-0">
                            <button
                                onClick={() => setActiveTab('inventory')}
                                className="p-2 bg-white text-gray-400 hover:text-gray-800 rounded-lg border border-gray-200 shadow-sm transition-all"
                            >
                                <ArrowLeft size={20} />
                            </button>
                            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                                <span className="w-8 h-8 rounded-lg bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
                                    <TrendingUp size={20} />
                                </span>
                                Stock Intelligence
                            </h1>
                        </div>
                    ) : activeTab === 'sales' ? (
                        <div className="flex items-center gap-4 shrink-0">
                            <button
                                onClick={() => setActiveTab('billing')}
                                className="p-2 bg-white text-gray-400 hover:text-gray-800 rounded-lg border border-gray-200 shadow-sm transition-all"
                            >
                                <ArrowLeft size={20} />
                            </button>
                            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                                <span className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                                    <Activity size={20} />
                                </span>
                                Sales Analytics
                            </h1>
                        </div>
                    ) : (
                        <h1 className="text-2xl font-bold text-gray-800 capitalize shrink-0 flex items-center gap-3">
                            {activeTab === 'dashboard' && <LayoutDashboard size={28} className="text-blue-600" />}
                            {activeTab === 'billing' && <Receipt size={28} className="text-purple-600" />}
                            {activeTab === 'inventory' && <Package size={28} className="text-orange-600" />}
                            {activeTab === 'reports' && <BarChart3 size={28} className="text-teal-600" />}
                            {activeTab === 'settings' && <SettingsIcon size={28} className="text-gray-600" />}
                            {activeTab}
                        </h1>
                    )}

                    {(activeTab === 'billing' || activeTab === 'inventory') && (
                        <div className="flex-1 max-w-md mx-6 relative hidden md:block">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                            <input
                                ref={searchInputRef}
                                type="text"
                                placeholder={activeTab === 'billing' ? "Scan barcode or search products..." : "Search inventory..."}
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' && searchTerm.trim() !== '') {
                                        setScanTrigger(prev => prev + 1);
                                    }
                                }}
                                className="w-full pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-none focus:outline-none focus:ring-2 focus:ring-purple-100 focus:border-purple-500 transition-all text-gray-800 placeholder-gray-400 text-sm shadow-sm"
                            />
                        </div>
                    )}


                    <div className="hidden md:flex items-center gap-4 shrink-0">
                        {/* Order Actions & Type Selector (Only for POS) */}
                        {activeTab === 'billing' && (
                            <div className="flex items-center gap-4 mr-4">
                                {/* Moved Buttons: Sales, Orders and Held */}
                                <div className="flex items-center gap-0 bg-white border border-gray-200 shadow-sm">
                                    <button
                                        onClick={() => setActiveTab('sales')}
                                        className="flex items-center gap-2 px-4 py-2 bg-white text-gray-600 hover:bg-gray-50 hover:text-indigo-600 transition-colors border-r border-gray-200"
                                    >
                                        <Activity size={16} />
                                        <span className="text-xs font-bold uppercase tracking-wider">Sales</span>
                                    </button>
                                    <button
                                        onClick={() => setIsHistoryOpen(true)}
                                        className="flex items-center gap-2 px-4 py-2 bg-white text-gray-600 hover:bg-gray-50 hover:text-purple-600 transition-colors border-r border-gray-200"
                                    >
                                        <FileText size={16} />
                                        <span className="text-xs font-bold uppercase tracking-wider">Orders</span>
                                    </button>
                                    <button
                                        onClick={() => setIsHeldOrdersOpen(true)}
                                        className="flex items-center gap-2 px-4 py-2 bg-white text-gray-600 hover:bg-gray-50 hover:text-orange-500 transition-colors"
                                    >
                                        <Clock size={16} />
                                        <span className="text-xs font-bold uppercase tracking-wider">Held</span>
                                    </button>
                                </div>

                                {/* Order Type Selector */}
                                <div className="flex items-center gap-0 bg-white shadow-sm border border-gray-200">
                                    <button
                                        onClick={() => setOrderType('walk-in')}
                                        className={`flex items-center gap-2 px-4 py-2 transition-all border-r border-gray-100 ${orderType === 'walk-in' ? 'bg-gray-800 text-white' : 'text-gray-500 hover:bg-gray-50'}`}
                                    >
                                        <User size={16} />
                                        <span className="text-xs font-bold uppercase tracking-wider">Walk-in</span>
                                    </button>
                                    <button
                                        onClick={() => setOrderType('uber-eats')}
                                        className={`flex items-center gap-2 px-4 py-2 transition-all border-r border-gray-100 ${orderType === 'uber-eats' ? 'bg-[#06C167] text-white' : 'text-gray-500 hover:bg-green-50'}`}
                                    >
                                        <Bike size={16} />
                                        <span className="text-xs font-bold uppercase tracking-wider">Uber</span>
                                    </button>
                                    <button
                                        onClick={() => setOrderType('pickme')}
                                        className={`flex items-center gap-2 px-4 py-2 transition-all border-r border-gray-100 ${orderType === 'pickme' ? 'bg-[#FED52F] text-black' : 'text-gray-500 hover:bg-yellow-50'}`}
                                    >
                                        <ShoppingBag size={16} />
                                        <span className="text-xs font-bold uppercase tracking-wider">PickMe</span>
                                    </button>
                                    <button
                                        onClick={() => setOrderType('online')}
                                        className={`flex items-center gap-2 px-4 py-2 transition-all ${orderType === 'online' ? 'bg-blue-600 text-white' : 'text-gray-500 hover:bg-blue-50'}`}
                                    >
                                        <Globe size={16} />
                                        <span className="text-xs font-bold uppercase tracking-wider">Online</span>
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* Inventory Actions */}
                        {activeTab === 'inventory' && (
                            <div className="flex items-center gap-0 bg-white shadow-sm border border-gray-200 mr-4">
                                <button
                                    onClick={() => setActiveTab('stock-insights')}
                                    className="flex items-center gap-2 px-4 py-2 transition-all border-r border-gray-100 text-purple-600 hover:bg-purple-50"
                                >
                                    <LineChart size={16} />
                                    <span className="text-xs font-bold uppercase tracking-wider">STOCKS</span>
                                </button>
                                <button
                                    onClick={() => setIsCategoryOpen(true)}
                                    className="flex items-center gap-2 px-4 py-2 transition-all border-r border-gray-100 text-gray-500 hover:bg-gray-50"
                                >
                                    <Layers size={16} />
                                    <span className="text-xs font-bold uppercase tracking-wider">Category</span>
                                </button>
                                <button
                                    onClick={() => setIsSizeOpen(true)}
                                    className="flex items-center gap-2 px-4 py-2 transition-all border-r border-gray-100 text-gray-500 hover:bg-gray-50"
                                >
                                    <Ruler size={16} />
                                    <span className="text-xs font-bold uppercase tracking-wider">Size</span>
                                </button>
                                <button
                                    onClick={() => setIsSupplierOpen(true)}
                                    className="flex items-center gap-2 px-4 py-2 transition-all border-r border-gray-100 text-gray-500 hover:bg-gray-50"
                                >
                                    <Truck size={16} />
                                    <span className="text-xs font-bold uppercase tracking-wider">Supplier</span>
                                </button>
                                <button
                                    onClick={() => { setProductToEdit(null); setIsProductModalOpen(true); }}
                                    className="flex items-center gap-2 px-4 py-2 transition-all bg-purple-600 text-white hover:bg-purple-700 border-r border-purple-500"
                                >
                                    <Plus size={16} />
                                    <span className="text-xs font-bold uppercase tracking-wider">Add Product</span>
                                </button>
                                <button
                                    onClick={() => setIsAddStockOpen(true)}
                                    className="flex items-center gap-2 px-4 py-2 transition-all bg-green-600 text-white hover:bg-green-700"
                                >
                                    <ArrowDownToLine size={16} />
                                    <span className="text-xs font-bold uppercase tracking-wider">Receive Stock</span>
                                </button>
                            </div>
                        )}

                        {/* Stock Insights Actions */}
                        {activeTab === 'stock-insights' && (
                            <div className="flex items-center gap-3 mr-4">
                                {/* Product Search Bar */}
                                <div className="relative" ref={insightsSearchRef}>
                                    <div className="flex items-center gap-0 bg-white border border-gray-200 shadow-sm h-9">
                                        <div className="px-3 flex items-center text-gray-400">
                                            <Search size={15} />
                                        </div>
                                        <input
                                            type="text"
                                            placeholder="Filter by product..."
                                            value={insightsQuery}
                                            onChange={(e) => {
                                                setInsightsQuery(e.target.value);
                                                setInsightsDropdownOpen(true);
                                            }}
                                            onFocus={() => setInsightsDropdownOpen(true)}
                                            className="w-52 py-1.5 text-sm text-gray-800 border-none outline-none bg-transparent placeholder-gray-400"
                                        />
                                        {insightsQuery && (
                                            <button
                                                onClick={clearInsightsSearch}
                                                className="px-2 text-gray-400 hover:text-red-500 transition-colors"
                                            >
                                                <X size={14} />
                                            </button>
                                        )}
                                    </div>
                                    {/* Dropdown */}
                                    {insightsDropdownOpen && filteredInsightsProducts.length > 0 && (
                                        <div className="absolute top-full left-0 mt-1 w-72 bg-white border border-gray-200 shadow-lg rounded-lg z-50 max-h-60 overflow-y-auto">
                                            {filteredInsightsProducts.slice(0, 20).map(p => (
                                                <button
                                                    key={p.id}
                                                    onClick={() => selectInsightsProduct(p)}
                                                    className={`w-full text-left px-4 py-2.5 hover:bg-indigo-50 transition-colors flex items-center justify-between gap-2 ${selectedInsightsProduct?.id === p.id ? 'bg-indigo-50 text-indigo-700' : 'text-gray-700'
                                                        }`}
                                                >
                                                    <span className="font-medium text-sm truncate">{p.name}</span>
                                                    {p.master_barcode && (
                                                        <span className="text-xs font-mono text-gray-400 shrink-0">{p.master_barcode}</span>
                                                    )}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                    {insightsDropdownOpen && insightsQuery && filteredInsightsProducts.length === 0 && (
                                        <div className="absolute top-full left-0 mt-1 w-64 bg-white border border-gray-200 shadow-lg rounded-lg z-50 px-4 py-3 text-sm text-gray-500">
                                            No products found
                                        </div>
                                    )}
                                </div>

                                <button
                                    onClick={() => {
                                        window.dispatchEvent(new CustomEvent('export-stock-insights'));
                                    }}
                                    className="flex items-center gap-2 h-9 px-4 py-2 bg-white text-gray-700 font-semibold border border-gray-200 shadow-sm hover:bg-gray-50 transition-colors rounded-none text-sm"
                                >
                                    <ArrowDownToLine size={16} />
                                    Export Report
                                </button>
                            </div>
                        )}

                        {/* Network Indicator */}
                        <div
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium transition-colors duration-300 cursor-default ${isOnline ? 'bg-white text-green-700 shadow-sm border border-gray-100' : 'bg-red-100 text-red-700'}`}
                            onMouseEnter={() => setIsHovering(true)}
                            onMouseLeave={() => setIsHovering(false)}
                        >
                            {isOnline ? <Wifi size={16} /> : <WifiOff size={16} />}
                            <AnimatePresence>
                                {showStatusText && (
                                    <motion.span
                                        initial={{ width: 0, opacity: 0 }}
                                        animate={{ width: "auto", opacity: 1 }}
                                        exit={{ width: 0, opacity: 0 }}
                                        transition={{ duration: 0.3, ease: "easeInOut" }}
                                        className="overflow-hidden whitespace-nowrap"
                                    >
                                        {isOnline ? 'Online' : 'Offline'}
                                    </motion.span>
                                )}
                            </AnimatePresence>
                        </div>
                    </div>
                </header>

                {/* =========================================
                    MOBILE-ONLY ACTION BARS (below header)
                ========================================= */}

                {/* Billing — Mobile action rows */}
                {activeTab === 'billing' && (
                    <div className="md:hidden -mt-1 mb-3 space-y-2">
                        {/* Row 1: Quick actions */}
                        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
                            <button
                                onClick={() => setIsHistoryOpen(true)}
                                className="flex items-center gap-1.5 px-3 py-2 bg-white border border-gray-200 rounded-xl text-gray-700 text-xs font-bold shadow-sm shrink-0 active:bg-gray-100"
                            >
                                <FileText size={14} className="text-purple-500" /> Orders
                            </button>
                            <button
                                onClick={() => setIsHeldOrdersOpen(true)}
                                className="flex items-center gap-1.5 px-3 py-2 bg-white border border-gray-200 rounded-xl text-gray-700 text-xs font-bold shadow-sm shrink-0 active:bg-gray-100"
                            >
                                <Clock size={14} className="text-orange-500" /> Held Orders
                            </button>
                            <button
                                onClick={() => setActiveTab('sales')}
                                className="flex items-center gap-1.5 px-3 py-2 bg-white border border-gray-200 rounded-xl text-gray-700 text-xs font-bold shadow-sm shrink-0 active:bg-gray-100"
                            >
                                <Activity size={14} className="text-indigo-500" /> Sales
                            </button>
                        </div>
                        {/* Row 2: Order Type */}
                        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
                            {[
                                { type: 'walk-in', icon: <User size={13} />, label: 'Walk-in', active: 'bg-gray-800 text-white border-gray-800' },
                                { type: 'uber-eats', icon: <Bike size={13} />, label: 'Uber Eats', active: 'bg-[#06C167] text-white border-[#06C167]' },
                                { type: 'pickme', icon: <ShoppingBag size={13} />, label: 'PickMe', active: 'bg-[#FED52F] text-black border-[#FED52F]' },
                                { type: 'online', icon: <Globe size={13} />, label: 'Online', active: 'bg-blue-600 text-white border-blue-600' },
                            ].map(({ type, icon, label, active }) => (
                                <button
                                    key={type}
                                    onClick={() => setOrderType(type)}
                                    className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border shadow-sm shrink-0 transition-all ${orderType === type ? active : 'bg-white text-gray-500 border-gray-200'
                                        }`}
                                >
                                    {icon} {label}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* Inventory — Mobile action rows */}
                {activeTab === 'inventory' && (
                    <div className="md:hidden -mt-1 mb-3 space-y-2">
                        {/* Primary actions */}
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                onClick={() => { setProductToEdit(null); setIsProductModalOpen(true); }}
                                className="flex items-center justify-center gap-2 py-2.5 bg-purple-600 text-white rounded-xl text-sm font-bold shadow-sm active:bg-purple-700"
                            >
                                <Plus size={16} /> Add Product
                            </button>
                            <button
                                onClick={() => setIsAddStockOpen(true)}
                                className="flex items-center justify-center gap-2 py-2.5 bg-green-600 text-white rounded-xl text-sm font-bold shadow-sm active:bg-green-700"
                            >
                                <ArrowDownToLine size={16} /> Receive Stock
                            </button>
                        </div>
                        {/* Secondary actions */}
                        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
                            <button
                                onClick={() => setActiveTab('stock-insights')}
                                className="flex items-center gap-1.5 px-3 py-2 bg-white border border-purple-200 rounded-xl text-purple-600 text-xs font-bold shadow-sm shrink-0 active:bg-purple-50"
                            >
                                <LineChart size={14} /> Stocks
                            </button>
                            <button
                                onClick={() => setIsCategoryOpen(true)}
                                className="flex items-center gap-1.5 px-3 py-2 bg-white border border-gray-200 rounded-xl text-gray-700 text-xs font-bold shadow-sm shrink-0 active:bg-gray-100"
                            >
                                <Layers size={14} /> Category
                            </button>
                            <button
                                onClick={() => setIsSizeOpen(true)}
                                className="flex items-center gap-1.5 px-3 py-2 bg-white border border-gray-200 rounded-xl text-gray-700 text-xs font-bold shadow-sm shrink-0 active:bg-gray-100"
                            >
                                <Ruler size={14} /> Size
                            </button>
                            <button
                                onClick={() => setIsSupplierOpen(true)}
                                className="flex items-center gap-1.5 px-3 py-2 bg-white border border-gray-200 rounded-xl text-gray-700 text-xs font-bold shadow-sm shrink-0 active:bg-gray-100"
                            >
                                <Truck size={14} /> Supplier
                            </button>
                        </div>
                    </div>
                )}

                {/* Stock Insights — Mobile search + export */}
                {activeTab === 'stock-insights' && (
                    <div className="md:hidden -mt-1 mb-3 flex gap-2">
                        <div className="relative flex-1" ref={null}>
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={15} />
                            <input
                                type="text"
                                placeholder="Filter by product..."
                                value={insightsQuery}
                                onChange={(e) => { setInsightsQuery(e.target.value); setInsightsDropdownOpen(true); }}
                                onFocus={() => setInsightsDropdownOpen(true)}
                                className="w-full pl-9 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:border-purple-400 shadow-sm"
                            />
                            {insightsQuery && (
                                <button onClick={clearInsightsSearch} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400">
                                    <X size={14} />
                                </button>
                            )}
                            {/* Dropdown */}
                            {insightsDropdownOpen && filteredInsightsProducts.length > 0 && (
                                <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-200 shadow-lg rounded-xl z-50 max-h-60 overflow-y-auto">
                                    {filteredInsightsProducts.slice(0, 20).map(p => (
                                        <button
                                            key={p.id}
                                            onClick={() => selectInsightsProduct(p)}
                                            className="w-full text-left px-4 py-2.5 hover:bg-indigo-50 text-sm text-gray-700 flex justify-between gap-2"
                                        >
                                            <span className="font-medium truncate">{p.name}</span>
                                            {p.master_barcode && <span className="text-xs font-mono text-gray-400 shrink-0">{p.master_barcode}</span>}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                        <button
                            onClick={() => window.dispatchEvent(new CustomEvent('export-stock-insights'))}
                            className="flex items-center gap-1.5 px-3 py-2.5 bg-white border border-gray-200 rounded-xl text-gray-700 text-xs font-bold shadow-sm shrink-0 active:bg-gray-100"
                        >
                            <ArrowDownToLine size={14} /> Export
                        </button>
                    </div>
                )}

                {/* Dynamic Content Based on Tab */}
                <div className={`min-h-0 h-full ${(activeTab === 'billing' || activeTab === 'stock-insights' || activeTab === 'sales') ? '' : 'bg-white rounded-2xl shadow-sm border border-gray-100 p-4 md:p-6'}`}>
                    {activeTab === 'dashboard' && <DashboardOverview onNavigate={setActiveTab} />}
                    {activeTab === 'billing' && (
                        <POSInterface
                            orderType={orderType}
                            isHistoryOpen={isHistoryOpen}
                            setIsHistoryOpen={setIsHistoryOpen}
                            isHeldOrdersOpen={isHeldOrdersOpen}
                            setIsHeldOrdersOpen={setIsHeldOrdersOpen}
                            searchTerm={searchTerm}
                            setSearchTerm={setSearchTerm}
                            scanTrigger={scanTrigger}
                            onScanComplete={() => {
                                setSearchTerm('');
                                setTimeout(() => {
                                    searchInputRef.current?.focus();
                                }, 50);
                            }}
                        />
                    )}
                    {activeTab === 'inventory' && (
                        <ProductList
                            searchTerm={searchTerm}
                            onEdit={(product) => { setProductToEdit(product); setIsProductModalOpen(true); }}
                            scanTrigger={scanTrigger}
                            onScanComplete={() => {
                                setSearchTerm('');
                            }}
                        />
                    )}
                    {activeTab === 'stock-insights' && (
                        <StockInsights onBack={() => setActiveTab('inventory')} />
                    )}
                    {activeTab === 'reports' && <SalesReports />}
                    {activeTab === 'settings' && <Settings />}
                    {activeTab === 'sales' && <SalesAnalytics />}
                </div>


                {/* Inventory Modals */}
                <ProductActionModal
                    isOpen={isProductModalOpen}
                    onClose={() => setIsProductModalOpen(false)}
                    productToEdit={productToEdit}
                />
                <AddStockModal
                    isOpen={isAddStockOpen}
                    onClose={() => setIsAddStockOpen(false)}
                />
                <CategoryManager
                    isOpen={isCategoryOpen}
                    onClose={() => setIsCategoryOpen(false)}
                />
                <SupplierManager
                    isOpen={isSupplierOpen}
                    onClose={() => setIsSupplierOpen(false)}
                />
                <SizeManager
                    isOpen={isSizeOpen}
                    onClose={() => setIsSizeOpen(false)}
                />
            </main>
        </div>
    );
};

export default Home;
