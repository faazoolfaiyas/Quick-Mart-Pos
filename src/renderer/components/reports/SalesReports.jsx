import React, { useState, useEffect } from 'react';
import { collection, query, orderBy, onSnapshot } from 'firebase/firestore';
import { db } from '../../../db/firebase';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from 'recharts';
import { DollarSign, ShoppingBag, TrendingUp, Calendar } from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';

const SalesReports = () => {
    const { currencySymbol } = useSettings();
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [stats, setStats] = useState({
        totalRevenue: 0,
        totalCommission: 0,
        netRevenue: 0,
        totalOrders: 0,
        averageOrderValue: 0
    });
    const [chartData, setChartData] = useState([]);

    useEffect(() => {
        // In a real app, we would query based on date range (e.g., this month)
        // For now, fetch all orders to demo
        const q = query(collection(db, "orders"), orderBy("createdAt", "desc"));

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const ordersData = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data(),
                createdAt: doc.data().createdAt?.toDate() || new Date()
            }));

            setOrders(ordersData);
            processData(ordersData);
            setLoading(false);
        }, (err) => {
            console.error("Error fetching orders:", err);
            setLoading(false);
        });

        return () => unsubscribe();
    }, []);

    const processData = (data) => {
        // 1. Calculate KPI Stats
        const totalRevenue = data.reduce((sum, order) => sum + (order.total || 0), 0);
        const totalCommission = data.reduce((sum, order) => sum + Number(order.commission?.amount || 0), 0);
        const netRevenue = totalRevenue - totalCommission;
        const totalOrders = data.length;
        const averageOrderValue = totalOrders > 0 ? netRevenue / totalOrders : 0;

        setStats({
            totalRevenue,
            totalCommission,
            netRevenue,
            totalOrders,
            averageOrderValue
        });

        // 2. Prepare Chart Data (Group by Date)
        const dailySales = {};

        // Sort by date ascending for chart
        const sortedData = [...data].sort((a, b) => a.createdAt - b.createdAt);

        sortedData.forEach(order => {
            const dateStr = order.createdAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
            if (!dailySales[dateStr]) {
                dailySales[dateStr] = { date: dateStr, sales: 0, orders: 0 };
            }
            const netOrderAmount = Number(order.total || 0) - Number(order.commission?.amount || 0);
            dailySales[dateStr].sales += netOrderAmount;
            dailySales[dateStr].orders += 1;
        });

        setChartData(Object.values(dailySales));
    };

    if (loading) {
        return (
            <div className="flex justify-center items-center h-full">
                <div className="animate-spin h-8 w-8 border-4 border-purple-500 rounded-full border-t-transparent"></div>
            </div>
        );
    }

    return (
        <div className="h-full flex flex-col space-y-6 overflow-y-auto pr-2">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-800">Sales Reports</h1>
                <div className="flex items-center gap-2 text-sm text-gray-500 bg-white px-3 py-1.5 rounded-lg border border-gray-100 shadow-sm">
                    <Calendar size={16} />
                    <span>All Time</span>
                </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                    <div className="flex items-center justify-between mb-4">
                        <div className="p-2 bg-green-100 text-green-600 rounded-lg">
                            <DollarSign size={24} />
                        </div>
                        <span className="text-xs font-medium text-green-600 bg-green-50 px-2 py-1 rounded-full">+12%</span>
                    </div>
                    <h3 className="text-gray-500 text-sm font-medium">Total Revenue</h3>
                    <p className="text-2xl font-bold text-gray-900 mt-1">
                        {currencySymbol}{stats.netRevenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                    <p className="text-xs text-gray-400 mt-1">After commission deductions</p>
                </div>

                <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                    <div className="flex items-center justify-between mb-4">
                        <div className="p-2 bg-blue-100 text-blue-600 rounded-lg">
                            <ShoppingBag size={24} />
                        </div>
                        <span className="text-xs font-medium text-blue-600 bg-blue-50 px-2 py-1 rounded-full">+5%</span>
                    </div>
                    <h3 className="text-gray-500 text-sm font-medium">Total Orders</h3>
                    <p className="text-2xl font-bold text-gray-900 mt-1">{stats.totalOrders}</p>
                </div>

                <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                    <div className="flex items-center justify-between mb-4">
                        <div className="p-2 bg-purple-100 text-purple-600 rounded-lg">
                            <TrendingUp size={24} />
                        </div>
                    </div>
                    <h3 className="text-gray-500 text-sm font-medium">Average Order Value</h3>
                    <p className="text-2xl font-bold text-gray-900 mt-1">
                        {currencySymbol}{stats.averageOrderValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                </div>
            </div>

            {/* Charts Section */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Sales Trend Chart */}
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                    <h3 className="text-lg font-bold text-gray-800 mb-6">Sales Trend</h3>
                    <div className="h-[300px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={chartData}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                                <XAxis
                                    dataKey="date"
                                    axisLine={false}
                                    tickLine={false}
                                    tick={{ fill: '#9ca3af', fontSize: 12 }}
                                    dy={10}
                                />
                                <YAxis
                                    axisLine={false}
                                    tickLine={false}
                                    tick={{ fill: '#9ca3af', fontSize: 12 }}
                                    tickFormatter={(value) => `${currencySymbol}${value}`}
                                />
                                <Tooltip
                                    cursor={{ fill: '#f9fafb' }}
                                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                                    formatter={(value) => `${currencySymbol}${value}`}
                                />
                                <Bar dataKey="sales" fill="#8b5cf6" radius={[4, 4, 0, 0]} barSize={40} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Recent Transactions Table (Simplified) */}
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex flex-col">
                    <h3 className="text-lg font-bold text-gray-800 mb-6">Recent Transactions</h3>
                    <div className="flex-1 overflow-auto">
                        <table className="w-full text-left">
                            <thead className="bg-gray-50/50 text-xs uppercase text-gray-500">
                                <tr>
                                    <th className="px-4 py-3 rounded-l-lg">Time</th>
                                    <th className="px-4 py-3">Items</th>
                                    <th className="px-4 py-3 text-right rounded-r-lg">Amount</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50">
                                {orders.slice(0, 5).map(order => (
                                    <tr key={order.id} className="text-sm">
                                        <td className="px-4 py-3 text-gray-500">
                                            {order.createdAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                        </td>
                                        <td className="px-4 py-3 text-gray-900 font-medium">
                                            {order.items?.length || 0} items
                                        </td>
                                        <td className="px-4 py-3 text-right font-bold text-gray-900">
                                            {currencySymbol}{order.total?.toFixed(2)}
                                        </td>
                                    </tr>
                                ))}
                                {orders.length === 0 && (
                                    <tr>
                                        <td colSpan="3" className="px-4 py-8 text-center text-gray-400">No transactions yet</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default SalesReports;
