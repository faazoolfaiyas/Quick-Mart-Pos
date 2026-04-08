import React, { useState, useEffect, useMemo } from 'react';
import { collection, query, orderBy, getDocs, limit, doc, runTransaction } from 'firebase/firestore';
import { db } from '../../../db/firebase';
import { X, FileText, Calendar, CreditCard, ChevronRight, Search, Filter, Printer, RefreshCcw, User, Bike, ShoppingBag, Globe, Edit, Trash2, Loader2, Store } from 'lucide-react';
import Button from '../ui/Button';
import OrderDetailModal from './OrderDetailModal';
import { printReceipt } from '../../utils/ReceiptPrinter';
import { useToast } from '../../context/ToastContext';
import { useSettings } from '../../context/SettingsContext';

const OrderHistoryModal = ({ isOpen, onClose, onEditOrder, currencySymbol = '$' }) => {
    const { success, error } = useToast();
    const { stores, storeSettings } = useSettings();
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedOrder, setSelectedOrder] = useState(null);
    const [orderToDelete, setOrderToDelete] = useState(null);
    const [deletingType, setDeletingType] = useState(null); // 'restore' | 'delete' | null

    // Filters
    const [searchTerm, setSearchTerm] = useState('');
    const [orderTypeFilter, setOrderTypeFilter] = useState('All');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');

    const fetchOrders = async () => {
        setLoading(true);
        try {
            // Fetch last 100 orders for better history view
            const q = query(collection(db, "orders"), orderBy("createdAt", "desc"), limit(100));
            const snapshot = await getDocs(q);
            const ordersData = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            setOrders(ordersData);
        } catch (err) {
            console.error("Error fetching order history:", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (isOpen) {
            fetchOrders();
            // Reset filters on open
            setSearchTerm('');
            setOrderTypeFilter('All');
            setStartDate('');
            setEndDate('');
        }
    }, [isOpen]);

    const openDetails = (order) => {
        setSelectedOrder(order);
    };

    const closeDetails = () => {
        setSelectedOrder(null);
    };

    const handleDeleteOrder = async (order, restoreStock) => {
        setDeletingType(restoreStock ? 'restore' : 'delete');
        try {
            await runTransaction(db, async (transaction) => {
                const orderRef = doc(db, "orders", order.id);
                const orderDoc = await transaction.get(orderRef);

                if (!orderDoc.exists()) {
                    throw new Error("Order not found or already deleted.");
                }

                if (restoreStock) {
                    const items = orderDoc.data().items || [];

                    // Read products to fetch current stock
                    const productDocsMap = new Map();
                    for (const item of items) {
                        const productRef = doc(db, "products", item.id);
                        const productSnap = await transaction.get(productRef);
                        if (productSnap.exists()) {
                            productDocsMap.set(item.id, productSnap);
                        }
                    }

                    // Restore stock
                    for (const item of items) {
                        const productSnap = productDocsMap.get(item.id);
                        if (productSnap) {
                            const currentStock = productSnap.data().stock || 0;
                            const productRef = doc(db, "products", item.id);
                            const updateData = { stock: currentStock + item.qty };
                            transaction.update(productRef, updateData);

                            // Sync product stock update
                            transaction.set(doc(db, 'sync_queue', `${Date.now()}_UPDATE_${item.id}_order_${order.id}`), {
                                action: 'UPDATE',
                                path: productRef.path,
                                docId: item.id,
                                data: updateData,
                                timestamp: Date.now()
                            });
                        }
                    }
                }

                // Delete the order
                transaction.delete(orderRef);

                // Sync order deletion
                transaction.set(doc(db, 'sync_queue', `${Date.now()}_DELETE_${order.id}`), {
                    action: 'DELETE',
                    path: `orders/${order.id}`,
                    docId: order.id,
                    data: null,
                    timestamp: Date.now()
                });
            });

            success(`Order #${order.id} deleted ${restoreStock ? 'and stock restored ' : ''}successfully.`);
            fetchOrders();
            setOrderToDelete(null); // Close modal on success
        } catch (err) {
            console.error("Error deleting order:", err);
            error(err.message || "Failed to delete order.");
        } finally {
            setDeletingType(null);
        }
    };

    // --- Filtering Logic ---
    const filteredOrders = useMemo(() => {
        return orders.filter(order => {
            // 1. Search (ID or Reference)
            const searchLower = searchTerm.toLowerCase();
            const matchesSearch = order.id.toLowerCase().includes(searchLower) ||
                (order.referenceId && order.referenceId.toLowerCase().includes(searchLower));

            // 2. Order Type
            const type = order.orderType || 'walk-in';
            const matchesType = orderTypeFilter === 'All' || type === orderTypeFilter;

            // 3. Date Range
            let matchesDate = true;
            if (startDate || endDate) {
                const orderDate = order.createdAt?.seconds ? new Date(order.createdAt.seconds * 1000) : new Date();
                // Strip time for comparison
                const checkDate = new Date(orderDate.getFullYear(), orderDate.getMonth(), orderDate.getDate());

                if (startDate) {
                    const start = new Date(startDate);
                    if (checkDate < start) matchesDate = false;
                }
                if (endDate) {
                    const end = new Date(endDate);
                    if (checkDate > end) matchesDate = false;
                }
            }

            return matchesSearch && matchesType && matchesDate;
        });
    }, [orders, searchTerm, orderTypeFilter, startDate, endDate]);


    // Helper for Type Badge
    const getTypeBadge = (type) => {
        const t = type || 'walk-in';
        switch (t) {
            case 'uber-eats':
                return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#06C167]/10 text-[#06C167] border border-[#06C167]/20 text-[10px] font-bold uppercase"><Bike size={10} /> Uber</span>;
            case 'pickme':
                return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FED52F]/20 text-[#856404] border border-[#FED52F]/30 text-[10px] font-bold uppercase"><ShoppingBag size={10} /> PickMe</span>;
            case 'online':
                return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 border border-blue-100 text-[10px] font-bold uppercase"><Globe size={10} /> Online</span>;
            default:
                return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 border border-gray-200 text-[10px] font-bold uppercase"><User size={10} /> Walk-in</span>;
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-5xl overflow-hidden flex flex-col max-h-[90vh]">
                {/* Header */}
                <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-white">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-purple-50 rounded-lg">
                            <FileText size={24} className="text-purple-600" />
                        </div>
                        <div>
                            <h2 className="text-xl font-bold text-gray-900">Order History</h2>
                            <p className="text-xs text-gray-500">View and manage past transactions</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full text-gray-400 hover:text-gray-600 transition-colors">
                        <X size={24} />
                    </button>
                </div>

                {/* Filters Bar */}
                <div className="p-4 bg-gray-50 border-b border-gray-200 flex flex-wrap gap-4 items-end">
                    {/* Search */}
                    <div className="flex-1 min-w-[200px]">
                        <label className="text-xs font-semibold text-gray-500 uppercase mb-1 block">Search Order ID</label>
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                            <input
                                type="text"
                                placeholder="e.g. 022026-15"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full pl-9 pr-4 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:border-purple-500 focus:ring-2 focus:ring-purple-100 outline-none"
                            />
                        </div>
                    </div>

                    {/* Order Type Filter */}
                    <div className="min-w-[150px]">
                        <label className="text-xs font-semibold text-gray-500 uppercase mb-1 block">Source</label>
                        <select
                            value={orderTypeFilter}
                            onChange={(e) => setOrderTypeFilter(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:border-purple-500 outline-none cursor-pointer"
                        >
                            <option value="All">All Sources</option>
                            <option value="walk-in">Walk-in</option>
                            <option value="uber-eats">Uber Eats</option>
                            <option value="pickme">PickMe Mart</option>
                            <option value="online">Online</option>
                        </select>
                    </div>

                    {/* Date Range */}
                    <div className="flex gap-2 items-end">
                        <div className="w-[130px]">
                            <label className="text-xs font-semibold text-gray-500 uppercase mb-1 block">From</label>
                            <input
                                type="date"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm outline-none"
                            />
                        </div>
                        <div className="w-[130px]">
                            <label className="text-xs font-semibold text-gray-500 uppercase mb-1 block">To</label>
                            <input
                                type="date"
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm outline-none"
                            />
                        </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2">
                        <Button variant="secondary" onClick={fetchOrders} className="h-[38px] px-3">
                            <RefreshCcw size={16} className={loading ? "animate-spin" : ""} />
                        </Button>
                    </div>
                </div>

                {/* Table \u2014 DESKTOP ONLY */}
                <div className="overflow-y-auto flex-1 bg-white">
                    {loading ? (
                        <div className="flex flex-col items-center justify-center h-40 text-gray-400">
                            <div className="animate-spin h-8 w-8 border-4 border-purple-500 rounded-full border-t-transparent mb-2"></div>
                            <p className="text-sm">Loading orders...</p>
                        </div>
                    ) : filteredOrders.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-40 text-gray-400">
                            <Filter size={32} className="mb-2 opacity-20" />
                            <p className="text-sm">No orders found matching filters.</p>
                        </div>
                    ) : (
                        <>
                            {/* Desktop Table */}
                            <table className="hidden md:table w-full text-left border-collapse">
                                <thead className="bg-gray-50 border-b border-gray-100 sticky top-0 z-10">
                                    <tr>
                                        <th className="px-6 py-3 text-xs font-semibold text-gray-500 uppercase">Order ID</th>
                                        <th className="px-6 py-3 text-xs font-semibold text-gray-500 uppercase">Date</th>
                                        <th className="px-6 py-3 text-xs font-semibold text-gray-500 uppercase">Store</th>
                                        <th className="px-6 py-3 text-xs font-semibold text-gray-500 uppercase">Source</th>
                                        <th className="px-6 py-3 text-xs font-semibold text-gray-500 uppercase">Payment</th>
                                        <th className="px-6 py-3 text-xs font-semibold text-gray-500 uppercase text-right">Total</th>
                                        <th className="px-6 py-3 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-50">
                                    {filteredOrders.map(order => (
                                        <tr
                                            key={order.id}
                                            onClick={() => openDetails(order)}
                                            className="hover:bg-gray-50 cursor-pointer transition-colors group"
                                        >
                                            <td className="px-6 py-4 text-sm font-mono font-medium text-gray-700">
                                                {order.id}
                                            </td>
                                            <td className="px-6 py-4 text-sm text-gray-600">
                                                <div className="flex items-center gap-2">
                                                    {order.createdAt?.seconds ? new Date(order.createdAt.seconds * 1000).toLocaleString() : 'N/A'}
                                                </div>
                                            </td>
                                            <td className="px-6 py-4 text-sm text-gray-600">
                                                <div className="flex items-center gap-1.5 text-orange-600 bg-orange-50 px-2 py-1 rounded-md w-fit border border-orange-100">
                                                    <Store size={12} />
                                                    <span className="font-semibold text-xs truncate max-w-[120px]">
                                                        {stores.find(s => s.id === order.storeId)?.name || 'Default'}
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4">
                                                {getTypeBadge(order.orderType)}
                                            </td>
                                            <td className="px-6 py-4 text-sm text-gray-700">
                                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-gray-100 text-xs font-medium border border-gray-200 capitalize">
                                                    {order.paymentMethod === 'card' ? <CreditCard size={12} /> : <span className="font-serif font-black text-green-600">{currencySymbol}</span>}
                                                    {order.paymentMethod}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 text-sm font-bold text-gray-900 text-right">
                                                {currencySymbol}{Number(order.total).toFixed(2)}
                                            </td>
                                            <td className="px-6 py-4 text-right">
                                                <div className="flex items-center justify-end gap-2 text-gray-400">
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); onEditOrder(order); }}
                                                        className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                                        title="Edit Order"
                                                    >
                                                        <Edit size={16} />
                                                    </button>
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            const store = stores.find(s => s.id === order.storeId);
                                                            const storeConfig = {
                                                                name: store?.name || storeSettings?.storeName,
                                                                address: store?.address || storeSettings?.address,
                                                                phone: store?.phone || storeSettings?.phone
                                                            };
                                                            printReceipt(order, currencySymbol, storeConfig);
                                                        }}
                                                        className="p-1.5 text-gray-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-colors"
                                                        title="Print Receipt"
                                                    >
                                                        <Printer size={16} />
                                                    </button>
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); setOrderToDelete(order); }}
                                                        className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                                                        title="Delete Order"
                                                    >
                                                        <Trash2 size={16} />
                                                    </button>
                                                    <ChevronRight size={16} className="text-gray-300 ml-1" />
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                            {/* Mobile Card List */}
                            <div className="md:hidden divide-y divide-gray-100">
                                {filteredOrders.map(order => (
                                    <div
                                        key={order.id}
                                        onClick={() => openDetails(order)}
                                        className="flex flex-col gap-2 px-4 py-3 hover:bg-gray-50 active:bg-gray-100 cursor-pointer transition-colors"
                                    >
                                        {/* Top row: ID + Total */}
                                        <div className="flex items-center justify-between">
                                            <span className="font-mono text-xs font-bold text-gray-700">#{order.id}</span>
                                            <span className="text-base font-bold text-gray-900">{currencySymbol}{Number(order.total).toFixed(2)}</span>
                                        </div>
                                        {/* Middle row: date */}
                                        <div className="text-xs text-gray-500">
                                            {order.createdAt?.seconds ? new Date(order.createdAt.seconds * 1000).toLocaleString() : 'N/A'}
                                        </div>
                                        {/* Badges row */}
                                        <div className="flex items-center gap-2 flex-wrap">
                                            {getTypeBadge(order.orderType)}
                                            <div className="flex items-center gap-1 text-orange-600 bg-orange-50 px-2 py-0.5 rounded-full border border-orange-100">
                                                <Store size={10} />
                                                <span className="text-[10px] font-bold truncate max-w-[90px]">
                                                    {stores.find(s => s.id === order.storeId)?.name || 'Default'}
                                                </span>
                                            </div>
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-100 text-[10px] font-medium border border-gray-200 capitalize">
                                                {order.paymentMethod === 'card' ? <CreditCard size={10} /> : <span className="font-serif font-black text-green-600 text-[9px]">{currencySymbol}</span>}
                                                {order.paymentMethod}
                                            </span>
                                        </div>
                                        {/* Action Buttons */}
                                        <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                                            <button
                                                onClick={() => { onEditOrder(order); }}
                                                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-600 text-xs font-bold active:bg-blue-100"
                                            >
                                                <Edit size={12} /> Edit
                                            </button>
                                            <button
                                                onClick={() => {
                                                    const store = stores.find(s => s.id === order.storeId);
                                                    const storeConfig = {
                                                        name: store?.name || storeSettings?.storeName,
                                                        address: store?.address || storeSettings?.address,
                                                        phone: store?.phone || storeSettings?.phone
                                                    };
                                                    printReceipt(order, currencySymbol, storeConfig);
                                                }}
                                                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-purple-50 text-purple-600 text-xs font-bold active:bg-purple-100"
                                            >
                                                <Printer size={12} /> Print
                                            </button>
                                            <button
                                                onClick={() => setOrderToDelete(order)}
                                                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 text-red-500 text-xs font-bold active:bg-red-100"
                                            >
                                                <Trash2 size={12} /> Delete
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </>
                    )}
                </div>

                {/* Footer Status */}
                <div className="px-6 py-3 bg-white border-t border-gray-100 text-xs text-gray-400 flex justify-between">
                    <span>Showing {filteredOrders.length} orders</span>
                    {filteredOrders.length >= 100 && <span className="text-orange-400">Limited to last 100 records</span>}
                </div>

            </div>

            {/* Order Detail Popup */}
            <OrderDetailModal
                isOpen={!!selectedOrder}
                onClose={closeDetails}
                order={selectedOrder}
                currencySymbol={currencySymbol}
            />

            {/* Delete Confirmation Modal */}
            {orderToDelete && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200" onClick={() => setOrderToDelete(null)}>
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
                        <div className="p-6 text-center">
                            <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
                                <Trash2 size={32} />
                            </div>
                            <h3 className="text-xl font-bold text-gray-900 mb-2">Delete Order #{orderToDelete.id}</h3>
                            <p className="text-sm text-gray-500 mb-6">How would you like to handle the stock for this canceled order?</p>

                            <div className="flex flex-col gap-3">
                                <Button
                                    onClick={() => handleDeleteOrder(orderToDelete, true)}
                                    disabled={deletingType !== null}
                                    className="w-full bg-red-600 hover:bg-red-700 text-white flex justify-center items-center h-11"
                                >
                                    {deletingType === 'restore' ? (
                                        <><Loader2 size={18} className="animate-spin mr-2" /> Deleting...</>
                                    ) : (
                                        "Delete & Restore Stock"
                                    )}
                                </Button>
                                <Button
                                    onClick={() => handleDeleteOrder(orderToDelete, false)}
                                    disabled={deletingType !== null}
                                    variant="secondary"
                                    className="w-full text-red-600 hover:bg-red-50 hover:text-red-700 bg-white border border-red-200 flex justify-center items-center h-11"
                                >
                                    {deletingType === 'delete' ? (
                                        <><Loader2 size={18} className="animate-spin mr-2" /> Deleting...</>
                                    ) : (
                                        "Only Delete"
                                    )}
                                </Button>
                                <Button
                                    onClick={() => setOrderToDelete(null)}
                                    disabled={deletingType !== null}
                                    variant="secondary"
                                    className="w-full h-11"
                                >
                                    Cancel
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default OrderHistoryModal;
