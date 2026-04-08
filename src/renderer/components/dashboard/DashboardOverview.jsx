import React, { useState, useEffect, useMemo } from 'react';
import { collection, query, where, getDocs, collectionGroup } from 'firebase/firestore';
import { db } from '../../../db/firebase';
import { DollarSign, Package, AlertTriangle, TrendingUp, Plus, ShoppingCart, Activity, Boxes, PieChart } from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';

const DashboardOverview = ({ onNavigate }) => {
    const { currencySymbol } = useSettings();
    const [ordersToday, setOrdersToday] = useState([]);
    const [ordersYesterday, setOrdersYesterday] = useState([]);
    const [ordersMonth, setOrdersMonth] = useState([]);
    const [products, setProducts] = useState([]);
    const [batchRows, setBatchRows] = useState([]);
    const [stats, setStats] = useState({
        netSalesToday: 0,
        grossSalesToday: 0,
        ordersTodayCount: 0,
        avgOrderToday: 0,
        commissionToday: 0,
        grossProfitToday: 0,
        salesGrowthVsYesterday: 0,
        lowStockCount: 0,
        totalProducts: 0,
        outOfStockCount: 0
    });
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchStats = async () => {
            try {
                const now = new Date();
                const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                const startOfYesterday = new Date(startOfToday);
                startOfYesterday.setDate(startOfYesterday.getDate() - 1);
                const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

                const [todaySnap, yesterdaySnap, monthSnap, productsSnap, batchesSnap] = await Promise.all([
                    getDocs(query(collection(db, "orders"), where("createdAt", ">=", startOfToday))),
                    getDocs(query(collection(db, "orders"), where("createdAt", ">=", startOfYesterday), where("createdAt", "<", startOfToday))),
                    getDocs(query(collection(db, "orders"), where("createdAt", ">=", startOfMonth))),
                    getDocs(collection(db, "products")),
                    getDocs(query(collectionGroup(db, "Stock_Batches")))
                ]);

                const mapOrders = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
                const todayOrders = mapOrders(todaySnap);
                const yesterdayOrders = mapOrders(yesterdaySnap);
                const monthOrders = mapOrders(monthSnap);
                const productRows = productsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
                const batches = batchesSnap.docs.map((d) => ({
                    id: d.id,
                    productId: d.ref.parent.parent?.id,
                    ...d.data()
                }));

                setOrdersToday(todayOrders);
                setOrdersYesterday(yesterdayOrders);
                setOrdersMonth(monthOrders);
                setProducts(productRows);
                setBatchRows(batches);
            } catch (error) {
                console.error("Error fetching dashboard stats:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchStats();
    }, []);

    useEffect(() => {
        const grossSalesToday = ordersToday.reduce((sum, o) => sum + Number(o.total || 0), 0);
        const commissionToday = ordersToday.reduce((sum, o) => sum + Number(o.commission?.amount || 0), 0);
        const netSalesToday = grossSalesToday - commissionToday;
        const ordersTodayCount = ordersToday.length;
        const avgOrderToday = ordersTodayCount > 0 ? netSalesToday / ordersTodayCount : 0;

        const totalCostToday = ordersToday.reduce((sum, o) => {
            const itemsCost = (o.items || []).reduce((iSum, item) => iSum + (Number(item.cost || 0) * Number(item.qty || 0)), 0);
            return sum + itemsCost;
        }, 0);
        const grossProfitToday = netSalesToday - totalCostToday;

        const yesterdayNet = ordersYesterday.reduce(
            (sum, o) => sum + (Number(o.total || 0) - Number(o.commission?.amount || 0)),
            0
        );
        const salesGrowthVsYesterday = yesterdayNet > 0
            ? ((netSalesToday - yesterdayNet) / yesterdayNet) * 100
            : (netSalesToday > 0 ? 100 : 0);

        const stockByProduct = {};
        batchRows.forEach((b) => {
            const pid = b.productId;
            if (!pid) return;
            stockByProduct[pid] = (stockByProduct[pid] || 0) + Number(b.current_quantity || 0);
        });

        let lowStockCount = 0;
        let outOfStockCount = 0;
        products.forEach((p) => {
            const stock = Number(stockByProduct[p.id] || 0);
            const min = Number(p.minStock || 5);
            if (stock <= 0) outOfStockCount += 1;
            if (stock > 0 && stock <= min) lowStockCount += 1;
        });

        setStats({
            netSalesToday,
            grossSalesToday,
            ordersTodayCount,
            avgOrderToday,
            commissionToday,
            grossProfitToday,
            salesGrowthVsYesterday,
            lowStockCount,
            totalProducts: products.length,
            outOfStockCount
        });
    }, [ordersToday, ordersYesterday, products, batchRows]);

    const topSourcesToday = useMemo(() => {
        const sourceMap = {};
        ordersToday.forEach((o) => {
            const key = o.orderType || 'walk-in';
            const net = Number(o.total || 0) - Number(o.commission?.amount || 0);
            sourceMap[key] = (sourceMap[key] || 0) + net;
        });
        return Object.entries(sourceMap)
            .map(([name, value]) => ({ name, value }))
            .sort((a, b) => b.value - a.value)
            .slice(0, 4);
    }, [ordersToday]);

    const monthNetSales = useMemo(
        () => ordersMonth.reduce((sum, o) => sum + (Number(o.total || 0) - Number(o.commission?.amount || 0)), 0),
        [ordersMonth]
    );

    const StatCard = ({ title, value, icon: Icon, colorClass, subtext }) => (
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex items-center justify-between">
            <div>
                <p className="text-gray-500 text-sm font-medium">{title}</p>
                <h3 className="text-3xl font-bold text-gray-800 mt-1">{value}</h3>
                {subtext && <p className="text-xs text-gray-400 mt-1">{subtext}</p>}
            </div>
            <div className={`p-4 rounded-xl ${colorClass}`}>
                <Icon size={24} />
            </div>
        </div>
    );

    const QuickAction = ({ title, icon: Icon, onClick, color }) => (
        <button
            onClick={onClick}
            className="flex flex-col items-center justify-center p-6 bg-white border border-gray-100 rounded-2xl shadow-sm hover:shadow-md hover:border-purple-200 transition-all group"
        >
            <div className={`p-4 rounded-full mb-3 transition-colors ${color === 'purple' ? 'bg-purple-50 text-purple-600 group-hover:bg-purple-100' : 'bg-blue-50 text-blue-600 group-hover:bg-blue-100'}`}>
                <Icon size={28} />
            </div>
            <span className="font-semibold text-gray-700">{title}</span>
        </button>
    );

    return (
        <div className="h-full overflow-y-auto pr-2 space-y-8">
            <header>
                <h1 className="text-2xl font-bold text-gray-800">Dashboard</h1>
                <p className="text-gray-500">Real-time business performance and inventory intelligence</p>
            </header>

            {/* Stats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <StatCard
                    title="Net Sales Today"
                    value={loading ? '-' : `${currencySymbol}${stats.netSalesToday.toFixed(2)}`}
                    icon={DollarSign}
                    colorClass="bg-green-100 text-green-600"
                    subtext={`${stats.ordersTodayCount} orders`}
                />
                <StatCard
                    title="Gross Profit Today"
                    value={loading ? '-' : `${currencySymbol}${stats.grossProfitToday.toFixed(2)}`}
                    icon={TrendingUp}
                    colorClass={stats.grossProfitToday >= 0 ? "bg-purple-100 text-purple-600" : "bg-red-100 text-red-600"}
                    subtext="Net sales - COGS"
                />
                <StatCard
                    title="Low Stock SKUs"
                    value={loading ? '-' : stats.lowStockCount}
                    icon={AlertTriangle}
                    colorClass={stats.lowStockCount > 0 ? "bg-red-100 text-red-600" : "bg-gray-100 text-gray-500"}
                    subtext={`${stats.outOfStockCount} out of stock`}
                />
                <StatCard
                    title="Total Products"
                    value={loading ? '-' : stats.totalProducts}
                    icon={Package}
                    colorClass="bg-blue-100 text-blue-600"
                    subtext="In inventory"
                />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                    <h2 className="text-lg font-bold text-gray-800 mb-4">Today Snapshot</h2>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div className="bg-gray-50 border border-gray-100 rounded-xl p-4">
                            <p className="text-xs text-gray-500 font-semibold uppercase">Gross Sales</p>
                            <p className="text-xl font-bold text-gray-900 mt-1">{currencySymbol}{stats.grossSalesToday.toFixed(2)}</p>
                        </div>
                        <div className="bg-gray-50 border border-gray-100 rounded-xl p-4">
                            <p className="text-xs text-gray-500 font-semibold uppercase">Commission</p>
                            <p className="text-xl font-bold text-amber-600 mt-1">{currencySymbol}{stats.commissionToday.toFixed(2)}</p>
                        </div>
                        <div className="bg-gray-50 border border-gray-100 rounded-xl p-4">
                            <p className="text-xs text-gray-500 font-semibold uppercase">Avg Order</p>
                            <p className="text-xl font-bold text-gray-900 mt-1">{currencySymbol}{stats.avgOrderToday.toFixed(2)}</p>
                        </div>
                        <div className="bg-gray-50 border border-gray-100 rounded-xl p-4">
                            <p className="text-xs text-gray-500 font-semibold uppercase">Growth vs Yesterday</p>
                            <p className={`text-xl font-bold mt-1 ${stats.salesGrowthVsYesterday >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                {stats.salesGrowthVsYesterday >= 0 ? '+' : ''}{stats.salesGrowthVsYesterday.toFixed(1)}%
                            </p>
                        </div>
                    </div>
                </div>

                <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                    <h2 className="text-lg font-bold text-gray-800 mb-4">Month-to-Date</h2>
                    <div className="space-y-3">
                        <div className="flex items-center justify-between bg-indigo-50 border border-indigo-100 rounded-xl px-4 py-3">
                            <span className="text-sm font-medium text-indigo-700">Net Sales</span>
                            <span className="text-base font-bold text-indigo-800">{currencySymbol}{monthNetSales.toFixed(2)}</span>
                        </div>
                        <div className="flex items-center justify-between bg-gray-50 border border-gray-100 rounded-xl px-4 py-3">
                            <span className="text-sm font-medium text-gray-600">Orders</span>
                            <span className="text-base font-bold text-gray-900">{ordersMonth.length}</span>
                        </div>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                    <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                        <PieChart size={18} className="text-blue-600" />
                        Top Sources Today
                    </h2>
                    {topSourcesToday.length === 0 ? (
                        <p className="text-sm text-gray-400">No sales yet for today.</p>
                    ) : (
                        <div className="space-y-3">
                            {topSourcesToday.map((s) => (
                                <div key={s.name} className="flex items-center justify-between border border-gray-100 rounded-lg px-3 py-2">
                                    <span className="text-sm font-medium text-gray-700 capitalize">{s.name}</span>
                                    <span className="font-bold text-gray-900">{currencySymbol}{s.value.toFixed(2)}</span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                    <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                        <Boxes size={18} className="text-orange-600" />
                        Inventory Health
                    </h2>
                    <div className="space-y-3">
                        <div className="flex items-center justify-between bg-red-50 border border-red-100 rounded-xl px-4 py-3">
                            <span className="text-sm font-medium text-red-700">Out of Stock</span>
                            <span className="font-bold text-red-800">{stats.outOfStockCount}</span>
                        </div>
                        <div className="flex items-center justify-between bg-amber-50 border border-amber-100 rounded-xl px-4 py-3">
                            <span className="text-sm font-medium text-amber-700">Low Stock</span>
                            <span className="font-bold text-amber-800">{stats.lowStockCount}</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Quick Actions */}
            <div>
                <h2 className="text-lg font-bold text-gray-800 mb-4">Quick Actions</h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                    <QuickAction
                        title="New Sale"
                        icon={ShoppingCart}
                        onClick={() => onNavigate('billing')}
                        color="purple"
                    />
                    <QuickAction
                        title="Add Product"
                        icon={Plus}
                        onClick={() => onNavigate('inventory')}
                        color="blue"
                    />
                    <QuickAction
                        title="View Reports"
                        icon={Activity}
                        onClick={() => onNavigate('reports')}
                        color="blue"
                    />
                </div>
            </div>

            {/* Alert Section (if low stock) */}
            {!loading && (stats.lowStockCount > 0 || stats.outOfStockCount > 0) && (
                <div className="bg-red-50 border border-red-100 rounded-xl p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <AlertTriangle className="text-red-500" />
                        <div>
                            <h4 className="font-bold text-red-700">Low Stock Alert</h4>
                            <p className="text-sm text-red-600">
                                {stats.outOfStockCount} out of stock and {stats.lowStockCount} low stock items need attention.
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={() => onNavigate('inventory')}
                        className="px-4 py-2 bg-white text-red-600 text-sm font-semibold rounded-lg border border-red-200 hover:bg-red-50 transition-colors"
                    >
                        Check Inventory
                    </button>
                </div>
            )}
        </div>
    );
};

export default DashboardOverview;
