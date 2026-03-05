import React, { useState, useEffect } from 'react';
import { collection, query, where, getDocs, orderBy, limit } from 'firebase/firestore';
import { db } from '../../../db/firebase';
import { DollarSign, Package, AlertTriangle, TrendingUp, Plus, ShoppingCart, ArrowRight } from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';

const DashboardOverview = ({ onNavigate }) => {
    const { currencySymbol } = useSettings();
    const [stats, setStats] = useState({
        salesToday: 0,
        ordersToday: 0,
        lowStockCount: 0,
        totalProducts: 0
    });
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchStats = async () => {
            try {
                // 1. Sales Today
                const today = new Date();
                today.setHours(0, 0, 0, 0);

                const ordersRef = collection(db, "orders");
                // Note: Firestore requires an index for this composite query. 
                // If it fails, we might need to fetch more and filter client-side or creating the index.
                // For safety in this demo without direct console access, checking all orders is safer for small datasets
                // but strictly we should use 'where("createdAt", ">=", today)'

                const ordersSnapshot = await getDocs(query(ordersRef, where("createdAt", ">=", today)));
                let salesToday = 0;
                let ordersToday = 0;

                ordersSnapshot.forEach(doc => {
                    const data = doc.data();
                    salesToday += data.total || 0;
                    ordersToday += 1;
                });

                // 2. Inventory Stats
                const productsSnapshot = await getDocs(collection(db, "products"));
                let lowStockCount = 0;
                let totalProducts = 0;

                productsSnapshot.forEach(doc => {
                    const data = doc.data();
                    totalProducts++;
                    if (data.stock <= (data.minStock || 5)) {
                        lowStockCount++;
                    }
                });

                setStats({
                    salesToday,
                    ordersToday,
                    lowStockCount,
                    totalProducts
                });

            } catch (error) {
                console.error("Error fetching dashboard stats:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchStats();
    }, []);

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
                <p className="text-gray-500">Welcome back to Quick Mart POS</p>
            </header>

            {/* Stats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <StatCard
                    title="Sales Today"
                    value={loading ? '-' : `${currencySymbol}${stats.salesToday.toFixed(2)}`}
                    icon={DollarSign}
                    colorClass="bg-green-100 text-green-600"
                    subtext={`${stats.ordersToday} orders`}
                />
                <StatCard
                    title="Low Stock Items"
                    value={loading ? '-' : stats.lowStockCount}
                    icon={AlertTriangle}
                    colorClass={stats.lowStockCount > 0 ? "bg-red-100 text-red-600" : "bg-gray-100 text-gray-500"}
                    subtext="Requires attention"
                />
                <StatCard
                    title="Total Products"
                    value={loading ? '-' : stats.totalProducts}
                    icon={Package}
                    colorClass="bg-blue-100 text-blue-600"
                    subtext="In inventory"
                />
                <StatCard
                    title="Performance"
                    value="+12%"
                    icon={TrendingUp}
                    colorClass="bg-purple-100 text-purple-600"
                    subtext="Vs. last week"
                />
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
                        icon={TrendingUp}
                        onClick={() => onNavigate('reports')}
                        color="blue"
                    />
                </div>
            </div>

            {/* Alert Section (if low stock) */}
            {!loading && stats.lowStockCount > 0 && (
                <div className="bg-red-50 border border-red-100 rounded-xl p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <AlertTriangle className="text-red-500" />
                        <div>
                            <h4 className="font-bold text-red-700">Low Stock Alert</h4>
                            <p className="text-sm text-red-600">You have {stats.lowStockCount} items running low on stock.</p>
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
