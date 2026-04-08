import React, { useState, useEffect, useMemo } from 'react';
import { collection, query, orderBy, getDocs, where } from 'firebase/firestore';
import { db } from '../../../db/firebase';
import { X, TrendingUp, DollarSign, ShoppingBag, CreditCard, Activity, Calendar, Award, Loader2, Globe } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend, BarChart, Bar } from 'recharts';
import Button from '../ui/Button';
import { useSettings } from '../../context/SettingsContext';

const COLORS = ['#8b5cf6', '#06C167', '#FED52F', '#3b82f6', '#f43f5e', '#facc15', '#2dd4bf'];

const SalesAnalytics = () => {
    const { currencySymbol } = useSettings();
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [dateRange, setDateRange] = useState('today'); // today, yesterday, week, month, all
    const [customStart, setCustomStart] = useState('');
    const [customEnd, setCustomEnd] = useState('');
    const [allOrders, setAllOrders] = useState([]); // Store all fetched orders

    const fetchOrders = async () => {
        setLoading(true);
        try {
            // Fetching all orders so we can calculate previous periods accurately
            const q = query(collection(db, "orders"), orderBy("createdAt", "desc"));
            const snapshot = await getDocs(q);
            const ordersData = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            setAllOrders(ordersData);
        } catch (err) {
            console.error("Error fetching analytics data:", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchOrders();
    }, []);

    // Calculate Time Boundaries based on Date Range
    const timeBoundaries = useMemo(() => {
        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

        let currentStart = null;
        let currentEnd = null;
        let prevStart = null;
        let prevEnd = null;

        if (dateRange === 'today') {
            currentStart = startOfToday;
            currentEnd = new Date(now);

            prevStart = new Date(startOfToday);
            prevStart.setDate(prevStart.getDate() - 1);
            prevEnd = new Date(startOfToday);
            prevEnd.setMilliseconds(-1);

        } else if (dateRange === 'yesterday') {
            currentStart = new Date(startOfToday);
            currentStart.setDate(currentStart.getDate() - 1);
            currentEnd = new Date(startOfToday);
            currentEnd.setMilliseconds(-1);

            prevStart = new Date(currentStart);
            prevStart.setDate(prevStart.getDate() - 1);
            prevEnd = new Date(currentStart);
            prevEnd.setMilliseconds(-1);

        } else if (dateRange === 'week') {
            currentStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
            currentEnd = new Date(now);

            prevStart = new Date(currentStart);
            prevStart.setDate(prevStart.getDate() - 7);
            prevEnd = new Date(currentStart);
            prevEnd.setMilliseconds(-1);

        } else if (dateRange === 'month') {
            currentStart = new Date(now.getFullYear(), now.getMonth(), 1);
            currentEnd = new Date(now);

            prevStart = new Date(currentStart);
            prevStart.setMonth(prevStart.getMonth() - 1);
            prevEnd = new Date(currentStart);
            prevEnd.setMilliseconds(-1);

        } else if (dateRange === 'custom') {
            if (customStart) {
                currentStart = new Date(customStart);
                currentEnd = customEnd ? new Date(customEnd) : new Date();
                currentEnd.setHours(23, 59, 59, 999);

                const timeDiff = currentEnd - currentStart;
                prevEnd = new Date(currentStart);
                prevEnd.setMilliseconds(-1);
                prevStart = new Date(prevEnd.getTime() - timeDiff);
            }
        }

        return { currentStart, currentEnd, prevStart, prevEnd };
    }, [dateRange, customStart, customEnd]);

    // Filtering logic based on time boundaries
    const filteredCurrentOrders = useMemo(() => {
        const { currentStart, currentEnd } = timeBoundaries;
        if (!currentStart && dateRange !== 'all') return [];

        return allOrders.filter(order => {
            if (!order.createdAt?.seconds) return false;
            const orderDate = new Date(order.createdAt.seconds * 1000);

            if (dateRange === 'all') return true;
            return orderDate >= currentStart && orderDate <= currentEnd;
        });
    }, [allOrders, timeBoundaries, dateRange]);

    const filteredPrevOrders = useMemo(() => {
        const { prevStart, prevEnd } = timeBoundaries;
        if (!prevStart || dateRange === 'all') return [];

        return allOrders.filter(order => {
            if (!order.createdAt?.seconds) return false;
            const orderDate = new Date(order.createdAt.seconds * 1000);
            return orderDate >= prevStart && orderDate <= prevEnd;
        });
    }, [allOrders, timeBoundaries, dateRange]);


    // Derived Analytics Data for Data Models
    const analytics = useMemo(() => {
        let totalRevenue = 0; // Net Revenue (after discounts)
        let totalGrossSales = 0; // Gross Sales (before discounts)
        let totalDiscount = 0;
        let totalCost = 0;
        let totalCommission = 0;

        const sourceMap = {};
        const paymentMap = {};
        const dailyRevenue = {};
        const productSales = {};

        // Calculate CURRENT period metrics
        filteredCurrentOrders.forEach(order => {
            const orderTotal = Number(order.total || 0);
            const orderDiscount = Number(order.discount || 0);

            totalRevenue += orderTotal;
            totalDiscount += orderDiscount;
            totalCommission += Number(order.commission?.amount || 0);
            // Gross Sales is Total Revenue + Discount
            totalGrossSales += (orderTotal + orderDiscount);

            // Cost calculation 
            if (order.items) {
                order.items.forEach(item => {
                    const cost = Number(item.cost || 0);
                    const qty = Number(item.qty || 1);
                    totalCost += (cost * qty);

                    // Top Products
                    if (!productSales[item.name]) {
                        productSales[item.name] = { name: item.name, qty: 0, revenue: 0 };
                    }
                    productSales[item.name].qty += qty;
                    const effectivePrice = item.customPrice !== undefined ? item.customPrice : item.price;
                    const discountAmt = item.discountAmount || 0;
                    productSales[item.name].revenue += ((effectivePrice - discountAmt) * qty);
                });
            }

            // Sources
            const source = order.orderType || 'walk-in';
            sourceMap[source] = (sourceMap[source] || 0) + orderTotal;

            // Payments
            const payMethod = order.paymentMethod || 'cash';
            paymentMap[payMethod] = (paymentMap[payMethod] || 0) + orderTotal;

            // Daily Trend
            if (order.createdAt?.seconds) {
                const dateObj = new Date(order.createdAt.seconds * 1000);
                const dateKey = dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
                dailyRevenue[dateKey] = (dailyRevenue[dateKey] || 0) + orderTotal;
            }
        });

        // Calculate PREVIOUS period metrics for Growth
        let prevTotalRevenue = 0;
        filteredPrevOrders.forEach(order => {
            prevTotalRevenue += Number(order.total || 0);
        });

        // Format for Recharts
        const trendData = Object.entries(dailyRevenue).map(([date, amount]) => ({ date, amount })).reverse();

        const sourceData = Object.entries(sourceMap).map(([name, value]) => ({
            name: name.charAt(0).toUpperCase() + name.slice(1),
            value
        }));

        const paymentData = Object.entries(paymentMap).map(([name, value]) => ({
            name: name.charAt(0).toUpperCase() + name.slice(1),
            value
        }));

        // Top 5 Products
        const topProducts = Object.values(productSales)
            .sort((a, b) => b.revenue - a.revenue)
            .slice(0, 5);

        // Core KPIs
        const totalOrders = filteredCurrentOrders.length;
        const averageOrderValue = totalOrders > 0 ? (totalRevenue / totalOrders) : 0;

        // Net Profit Calculation (Revenue - COGS)
        const netProfit = totalRevenue - totalCost - totalCommission;

        // Growth % Calculation
        let salesGrowth = 0;
        if (prevTotalRevenue > 0) {
            salesGrowth = ((totalRevenue - prevTotalRevenue) / prevTotalRevenue) * 100;
        } else if (prevTotalRevenue === 0 && totalRevenue > 0) {
            salesGrowth = 100; // Meaningful proxy for infinite growth from 0
        }

        return {
            totalGrossSales,
            netProfit,
            totalOrders,
            averageOrderValue,
            salesGrowth,
            totalRevenue,
            totalDiscount,
            totalCommission,
            trendData,
            sourceData,
            paymentData,
            topProducts,
            hasPrevData: dateRange !== 'all'
        };
    }, [filteredCurrentOrders, filteredPrevOrders, dateRange]);

    // Custom Tooltip component for Recharts
    const CustomTooltip = ({ active, payload, label, formatter }) => {
        if (active && payload && payload.length) {
            return (
                <div className="bg-white p-3 border border-gray-100 shadow-xl rounded-xl">
                    <p className="text-gray-500 font-medium text-xs mb-1">{label}</p>
                    {payload.map((entry, index) => (
                        <p key={index} className="font-bold text-sm" style={{ color: entry.color }}>
                            {formatter ? formatter(entry.value) : entry.value}
                        </p>
                    ))}
                </div>
            );
        }
        return null;
    };

    return (
        <div className="flex flex-col h-full bg-slate-50 relative p-6 overflow-y-auto w-full absolute inset-0 rounded-2xl">
            {/* Context Filters */}
            <div className="flex flex-wrap items-center gap-4 mb-6">
                <div className="flex bg-white p-1 rounded-xl shadow-sm border border-gray-200">
                    {['today', 'yesterday', 'week', 'month', 'all'].map(range => (
                        <button
                            key={range}
                            onClick={() => setDateRange(range)}
                            className={`px-4 py-1.5 text-xs font-bold capitalize rounded-lg transition-all duration-200 ${dateRange === range
                                ? 'bg-indigo-50 text-indigo-700 shadow-sm border border-indigo-100'
                                : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
                                }`}
                        >
                            {range}
                        </button>
                    ))}
                    <button
                        onClick={() => setDateRange('custom')}
                        className={`px-4 py-1.5 text-xs font-bold capitalize rounded-lg transition-all duration-200 flex items-center gap-1 ${dateRange === 'custom'
                            ? 'bg-indigo-50 text-indigo-700 shadow-sm border border-indigo-100'
                            : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
                            }`}
                    >
                        <Calendar size={12} /> Custom
                    </button>
                </div>

                {dateRange === 'custom' && (
                    <div className="flex items-center gap-2 animate-in fade-in duration-300">
                        <input
                            type="date"
                            value={customStart}
                            onChange={e => setCustomStart(e.target.value)}
                            className="px-3 py-1.5 border border-gray-200 rounded-lg text-xs outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400 font-medium text-gray-700 bg-white shadow-sm"
                        />
                        <span className="text-gray-400">—</span>
                        <input
                            type="date"
                            value={customEnd}
                            onChange={e => setCustomEnd(e.target.value)}
                            className="px-3 py-1.5 border border-gray-200 rounded-lg text-xs outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400 font-medium text-gray-700 bg-white shadow-sm"
                        />
                    </div>
                )}
            </div>

            {loading ? (
                <div className="flex flex-col items-center justify-center h-[60vh] text-gray-400">
                    <Loader2 className="animate-spin mb-4 text-indigo-500" size={40} />
                    <p className="font-medium text-indigo-900/50">Aggregating Sales Data...</p>
                </div>
            ) : (
                <div className="space-y-6">

                    {/* KPI Cards (5 Items) */}
                    <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
                        <KPICard
                            title="Gross Sales"
                            value={`${analytics.totalGrossSales.toFixed(2)}`}
                            icon={<DollarSign size={20} />}
                            color="bg-emerald-50 text-emerald-700 border-emerald-100"
                            iconBg="bg-emerald-100"
                            prefix={currencySymbol}
                            subtitle="Revenue before deductions"
                        />
                        <KPICard
                            title="Net Profit"
                            value={`${analytics.netProfit.toFixed(2)}`}
                            icon={<Award size={20} />}
                            color="bg-purple-50 text-purple-700 border-purple-100"
                            iconBg="bg-purple-100"
                            prefix={currencySymbol}
                            subtitle="Revenue - COGS"
                        />
                        <KPICard
                            title="Total Orders"
                            value={analytics.totalOrders}
                            icon={<ShoppingBag size={20} />}
                            color="bg-blue-50 text-blue-700 border-blue-100"
                            iconBg="bg-blue-100"
                            subtitle="Completed transactions"
                        />
                        <KPICard
                            title="AOV"
                            value={`${analytics.averageOrderValue.toFixed(2)}`}
                            icon={<Activity size={20} />}
                            color="bg-amber-50 text-amber-700 border-amber-100"
                            iconBg="bg-amber-100"
                            prefix={currencySymbol}
                            subtitle="Average Order Value"
                        />
                        <KPICard
                            title="Sales Growth"
                            value={`${analytics.salesGrowth > 0 ? '+' : ''}${analytics.salesGrowth.toFixed(1)}%`}
                            icon={<TrendingUp size={20} />}
                            color={analytics.salesGrowth >= 0 ? "bg-teal-50 text-teal-700 border-teal-100" : "bg-rose-50 text-rose-700 border-rose-100"}
                            iconBg={analytics.salesGrowth >= 0 ? "bg-teal-100" : "bg-rose-100"}
                            subtitle={analytics.hasPrevData ? "vs. previous period" : "Lifetime data"}
                        />
                    </div>

                    <div className="grid grid-cols-3 gap-6">
                        {/* Main Chart: Revenue Trend */}
                        <div className="col-span-2 bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
                            <h3 className="text-sm font-bold text-gray-800 mb-6 flex items-center gap-2 uppercase tracking-wide">
                                <TrendingUp size={16} className="text-indigo-500" /> Revenue Trend
                            </h3>
                            <div className="h-[280px]">
                                <ResponsiveContainer width="100%" height="100%">
                                    <LineChart data={analytics.trendData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                                        <XAxis
                                            dataKey="date"
                                            axisLine={false}
                                            tickLine={false}
                                            tick={{ fill: '#9ca3af', fontSize: 12, fontWeight: 600 }}
                                            dy={10}
                                        />
                                        <YAxis
                                            axisLine={false}
                                            tickLine={false}
                                            tick={{ fill: '#9ca3af', fontSize: 12, fontWeight: 600 }}
                                            tickFormatter={(value) => `${currencySymbol}${value}`}
                                            width={60}
                                        />
                                        <Tooltip content={<CustomTooltip formatter={(val) => `${currencySymbol}${Number(val).toFixed(2)}`} />} />
                                        <Line
                                            type="monotone"
                                            dataKey="amount"
                                            stroke="#6366f1"
                                            strokeWidth={4}
                                            dot={{ r: 4, strokeWidth: 2, fill: '#fff' }}
                                            activeDot={{ r: 6, strokeWidth: 0, fill: '#4f46e5' }}
                                        />
                                    </LineChart>
                                </ResponsiveContainer>
                            </div>
                        </div>

                        {/* Order Source Donut */}
                        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex flex-col">
                            <h3 className="text-sm font-bold text-gray-800 mb-6 flex items-center gap-2 uppercase tracking-wide">
                                <Globe size={16} className="text-sky-500" /> Revenue by Source
                            </h3>
                            <div className="flex-1 h-[200px]">
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie
                                            data={analytics.sourceData}
                                            cx="50%"
                                            cy="50%"
                                            innerRadius={60}
                                            outerRadius={80}
                                            paddingAngle={5}
                                            dataKey="value"
                                            stroke="none"
                                        >
                                            {analytics.sourceData.map((entry, index) => (
                                                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                            ))}
                                        </Pie>
                                        <Tooltip content={<CustomTooltip formatter={(val) => `${currencySymbol}${Number(val).toFixed(2)}`} />} />
                                        <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', fontWeight: 600, color: '#4b5563' }} />
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-6">
                        {/* Top Products Bar Chart */}
                        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
                            <h3 className="text-sm font-bold text-gray-800 mb-6 flex items-center gap-2 uppercase tracking-wide">
                                <Award size={16} className="text-yellow-500" /> Top Selling Products
                            </h3>
                            <div className="h-[220px]">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={analytics.topProducts} layout="vertical" margin={{ top: 0, right: 30, left: 0, bottom: 0 }}>
                                        <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="#f3f4f6" />
                                        <XAxis type="number" hide />
                                        <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fill: '#4b5563', fontSize: 11, fontWeight: 600 }} width={120} />
                                        <Tooltip cursor={{ fill: '#f3f4f6' }} content={<CustomTooltip formatter={(val) => `${currencySymbol}${Number(val).toFixed(2)}`} />} />
                                        <Bar dataKey="revenue" fill="#8b5cf6" radius={[0, 4, 4, 0]}>
                                            {
                                                analytics.topProducts.map((entry, index) => (
                                                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                                ))
                                            }
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>

                        {/* Payment Methods Donut */}
                        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
                            <h3 className="text-sm font-bold text-gray-800 mb-6 flex items-center gap-2 uppercase tracking-wide">
                                <CreditCard size={16} className="text-teal-500" /> Payment Methods
                            </h3>
                            <div className="h-[220px]">
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie
                                            data={analytics.paymentData}
                                            cx="50%"
                                            cy="50%"
                                            innerRadius={50}
                                            outerRadius={80}
                                            paddingAngle={2}
                                            dataKey="value"
                                            stroke="none"
                                        >
                                            {analytics.paymentData.map((entry, index) => (
                                                <Cell key={`cell-${index}`} fill={index === 0 ? '#10b981' : '#3b82f6'} />
                                            ))}
                                        </Pie>
                                        <Tooltip content={<CustomTooltip formatter={(val) => `${currencySymbol}${Number(val).toFixed(2)}`} />} />
                                        <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', fontWeight: 600, color: '#4b5563' }} />
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    </div>

                </div>
            )}
        </div>
    );
};

// Helper Component for KPIs
const KPICard = ({ title, value, icon, color, iconBg, prefix = '', subtitle }) => (
    <div className={`p-5 rounded-2xl border shadow-sm ${color} relative overflow-hidden bg-white`}>
        <div className="flex justify-between items-start mb-2">
            <h4 className="text-xs font-bold uppercase tracking-wider opacity-70">{title}</h4>
            <div className={`p-2 rounded-xl ${iconBg} bg-opacity-50`}>
                {icon}
            </div>
        </div>
        <div className="flex items-baseline gap-1 mt-1">
            {prefix && <span className="text-xl font-bold opacity-60">{prefix}</span>}
            <span className="text-2xl font-black tracking-tight">{value}</span>
        </div>
        {subtitle && (
            <p className="text-[10px] font-bold mt-2 opacity-60 uppercase tracking-wider">{subtitle}</p>
        )}
    </div>
);

export default SalesAnalytics;

