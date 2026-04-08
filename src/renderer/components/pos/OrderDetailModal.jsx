import React from 'react';
import { X, Printer, Calendar, CreditCard, User, Bike, ShoppingBag, Globe, Package, MapPin, Phone } from 'lucide-react';
import Button from '../ui/Button';
import { printReceipt } from '../../utils/ReceiptPrinter';
import { useSettings } from '../../context/SettingsContext';

const OrderDetailModal = ({ isOpen, onClose, order, currencySymbol = '$' }) => {
    const { stores, storeSettings } = useSettings();
    if (!isOpen || !order) return null;

    let originalSubtotal = 0;
    let totalItemDiscount = 0;

    if (order && order.items) {
        order.items.forEach(item => {
            let originalPrice = Number(item.price);
            let effectivePrice = item.customPrice !== undefined ? Number(item.customPrice) : Number(item.price);
            if (item.discountAmount) effectivePrice -= Number(item.discountAmount);

            originalSubtotal += (originalPrice * item.qty);
            totalItemDiscount += ((originalPrice - effectivePrice) * item.qty);
        });
    }

    const orderDiscount = Number(order.discount || 0);
    const totalCombinedDiscount = totalItemDiscount + orderDiscount;
    const commissionAmount = Number(order.commission?.amount || 0);
    const netAfterCommission = Number(order.total || 0) - commissionAmount;

    const format = (val) => Number.isInteger(Number(val)) ? val : Number(val).toFixed(2);

    // Helper for Type Badge (Reused logic, could be a utility)
    const getTypeBadge = (type) => {
        const t = type || 'walk-in';
        switch (t) {
            case 'uber-eats':
                return <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#06C167]/10 text-[#06C167] border border-[#06C167]/20 text-xs font-bold uppercase"><Bike size={14} /> Uber Eats</span>;
            case 'pickme':
                return <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FED52F]/20 text-[#856404] border border-[#FED52F]/30 text-xs font-bold uppercase"><ShoppingBag size={14} /> PickMe Mart</span>;
            case 'online':
                return <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-blue-50 text-blue-600 border border-blue-100 text-xs font-bold uppercase"><Globe size={14} /> Online Store</span>;
            default:
                return <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-gray-100 text-gray-600 border border-gray-200 text-xs font-bold uppercase"><User size={14} /> Walk-in Customer</span>;
        }
    };

    return (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">

                {/* Header */}
                <div className="bg-gray-50 p-6 border-b border-gray-100 flex justify-between items-start">
                    <div>
                        <div className="flex items-center gap-3 mb-2">
                            <h2 className="text-2xl font-bold text-gray-900">Order Details</h2>
                            {getTypeBadge(order.orderType)}
                        </div>
                        <div className="flex items-center gap-4 text-sm text-gray-500 mt-2">
                            <span className="font-mono bg-white border border-gray-200 px-2 py-0.5 rounded text-gray-700">#{order.id}</span>
                            {order.referenceId && (
                                <span className="font-mono bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded font-bold">Ref: {order.referenceId}</span>
                            )}
                            <span className="flex items-center gap-1"><Calendar size={14} /> {new Date(order.createdAt?.seconds * 1000 || Date.now()).toLocaleString()}</span>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-white rounded-full text-gray-400 hover:text-gray-600 transition-all shadow-sm">
                        <X size={24} />
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-6 space-y-8">

                    {/* Customer / Delivery Info (Stub for future) */}
                    {(order.orderType === 'uber-eats' || order.orderType === 'pickme' || order.orderType === 'online') && (
                        <div className="bg-blue-50/50 rounded-xl p-4 border border-blue-100">
                            <h3 className="text-sm font-bold text-blue-800 uppercase mb-3 flex items-center gap-2">
                                <MapPin size={16} /> Delivery Information
                            </h3>
                            <div className="grid grid-cols-2 gap-4 text-sm">
                                <div>
                                    <p className="text-gray-500 text-xs uppercase mb-1">Customer Name</p>
                                    <p className="font-medium text-gray-900">{order.customerName || 'Guest'}</p>
                                </div>
                                <div>
                                    <p className="text-gray-500 text-xs uppercase mb-1">Contact</p>
                                    <p className="font-medium text-gray-900 flex items-center gap-1">
                                        <Phone size={12} /> {order.customerPhone || 'N/A'}
                                    </p>
                                </div>
                                {order.deliveryAddress && (
                                    <div className="col-span-2">
                                        <p className="text-gray-500 text-xs uppercase mb-1">Address</p>
                                        <p className="font-medium text-gray-900">{order.deliveryAddress}</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Order Items */}
                    <div>
                        <h3 className="text-sm font-bold text-gray-900 uppercase mb-4 flex items-center gap-2">
                            <Package size={18} className="text-purple-600" /> Items Purchased
                        </h3>
                        <div className="border rounded-xl overflow-hidden border-gray-200">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-gray-50 text-gray-500 font-medium border-b border-gray-200">
                                    <tr>
                                        <th className="px-4 py-3">Item</th>
                                        <th className="px-4 py-3 text-center">Qty</th>
                                        <th className="px-4 py-3 text-right">Price</th>
                                        <th className="px-4 py-3 text-right">Total</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {order.items.map((item, idx) => (
                                        <tr key={idx} className="hover:bg-gray-50/50">
                                            <td className="px-4 py-3">
                                                <div className="font-medium text-gray-900">{item.name}</div>
                                                {item.size && item.size !== 'N/A' && (
                                                    <div className="text-xs text-gray-500">{item.size}</div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-center text-gray-600">{item.qty}</td>
                                            <td className="px-4 py-3 text-right text-gray-600">{currencySymbol}{Number(item.price).toFixed(2)}</td>
                                            <td className="px-4 py-3 text-right font-medium text-gray-900">{currencySymbol}{(item.price * item.qty).toFixed(2)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Payment Summary */}
                    <div className="flex justify-end">
                        <div className="w-64 space-y-3">
                            <div className="flex justify-between text-gray-600 text-sm">
                                <span>{totalItemDiscount > 0 ? `Subtotal (${currencySymbol}${format(originalSubtotal)} - ${currencySymbol}${format(totalItemDiscount)})` : 'Subtotal'}</span>
                                <span>{currencySymbol}{(originalSubtotal - totalItemDiscount).toFixed(2)}</span>
                            </div>
                            {totalCombinedDiscount > 0 ? (
                                <div className="flex justify-between text-gray-600 text-sm text-red-500">
                                    <span>{totalItemDiscount > 0 && orderDiscount > 0 ? `Total Discount (${currencySymbol}${format(totalItemDiscount)} + ${currencySymbol}${format(orderDiscount)})` : 'Discount'}</span>
                                    <span>-{currencySymbol}{totalCombinedDiscount.toFixed(2)}</span>
                                </div>
                            ) : (
                                <div className="flex justify-between text-gray-600 text-sm">
                                    <span>Discount</span>
                                    <span>-{currencySymbol}0.00</span>
                                </div>
                            )}
                            <div className="pt-3 border-t border-gray-200 flex justify-between items-center">
                                <span className="font-bold text-gray-900">Total</span>
                                <span className="text-2xl font-bold text-purple-600">{currencySymbol}{Number(order.total).toFixed(2)}</span>
                            </div>
                            {(order.orderType === 'uber-eats' || order.orderType === 'pickme') && (
                                <>
                                    <div className="flex justify-between text-gray-600 text-sm">
                                        <span>Commission</span>
                                        <span>-{currencySymbol}{commissionAmount.toFixed(2)}</span>
                                    </div>
                                    <div className="flex justify-between text-gray-800 text-sm font-semibold">
                                        <span>Net After Commission</span>
                                        <span>{currencySymbol}{netAfterCommission.toFixed(2)}</span>
                                    </div>
                                </>
                            )}
                            <div className="bg-gray-50 p-3 rounded-lg border border-gray-100 space-y-1">
                                <div className="flex justify-between text-xs text-gray-600">
                                    <span className="flex items-center gap-1"><CreditCard size={12} /> Payment Method</span>
                                    <span className="font-medium capitalize">{order.paymentMethod}</span>
                                </div>
                                <div className="flex justify-between text-xs text-gray-600">
                                    <span>Amount Paid</span>
                                    <span className="font-medium">{currencySymbol}{Number(order.amountPaid || order.total).toFixed(2)}</span>
                                </div>
                                <div className="flex justify-between text-xs text-gray-600">
                                    <span>Change</span>
                                    <span className="font-medium">{currencySymbol}{Number(order.change || 0).toFixed(2)}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Footer Actions */}
                <div className="p-6 border-t border-gray-100 bg-gray-50 flex justify-between items-center">
                    <Button variant="ghost" className="text-gray-500 hover:text-gray-700" onClick={onClose}>
                        Close
                    </Button>
                    <Button onClick={() => {
                        const store = stores.find(s => s.id === order.storeId);
                        const storeConfig = {
                            name: store?.name || storeSettings?.storeName,
                            address: store?.address || storeSettings?.address,
                            phone: store?.phone || storeSettings?.phone
                        };
                        printReceipt(order, currencySymbol, storeConfig);
                    }} className="bg-gray-900 text-white hover:bg-black shadow-lg shadow-gray-200 hover:shadow-xl transition-all">
                        <Printer size={18} className="mr-2" />
                        Print Thermal Receipt
                    </Button>
                </div>
            </div>
        </div>
    );
};

export default OrderDetailModal;
