import React, { useState, useEffect } from 'react';
import { X, CheckCircle, Banknote, CreditCard, Loader2, Store } from 'lucide-react';
import Button from '../ui/Button';
import Input from '../ui/Input';
import { runTransaction, doc, collection, serverTimestamp, addDoc, getDoc } from 'firebase/firestore';
import { db } from '../../../db/firebase';
import { useToast } from '../../context/ToastContext';
import { useSettings } from '../../context/SettingsContext';
import { printReceipt } from '../../utils/ReceiptPrinter';

const CheckoutModal = ({ isOpen, onClose, cart, total, discount, orderType, onOrderComplete, editingOrderId, customOrderId, currencySymbol = '$', referenceId, activeStoreId }) => {
    const { success, error } = useToast();
    const { stores, storeSettings } = useSettings();
    const activeStore = stores?.find(s => s.id === activeStoreId);
    const activeStoreName = activeStore?.name || null;

    // Define the storeConfig to pass to the receipt printer
    const storeConfig = {
        name: activeStore?.name || storeSettings?.storeName,
        address: activeStore?.address || storeSettings?.address,
        phone: activeStore?.phone || storeSettings?.phone
    };

    const [loading, setLoading] = useState(false);
    const [paymentMethod, setPaymentMethod] = useState('cash'); // cash, card
    const [amountPaid, setAmountPaid] = useState('');
    const [change, setChange] = useState(0);

    useEffect(() => {
        if (isOpen) {
            setAmountPaid('');
            setChange(0);
        }
    }, [isOpen]);

    // Calculate change whenever amountPaid updates
    useEffect(() => {
        const paid = parseFloat(amountPaid) || 0;
        if (paid >= total) {
            setChange(paid - total);
        } else {
            setChange(0);
        }
    }, [amountPaid, total]);

    const handleProcessOrder = async () => {
        if (cart.length === 0) return;
        if (paymentMethod === 'cash' && (parseFloat(amountPaid) || 0) < total) {
            error("Insufficient payment amount");
            return;
        }

        setLoading(true);

        const orderItems = cart.map(item => ({
            id: item.id,
            name: item.name,
            qty: item.qty,
            price: item.price,
            size: item.size || 'N/A',
            batch_id: item.batch_id || null,
            cost: item.cost || 0,
            ...(item.customPrice !== undefined && { customPrice: item.customPrice }),
            ...(item.discountAmount !== undefined && { discountAmount: item.discountAmount }),
            ...(item.discountPercent !== undefined && { discountPercent: item.discountPercent })
        }));

        // 1. FORECAST ORDER ID (Fast Read)
        let forecastedOrderId = customOrderId || editingOrderId;
        const date = new Date();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const year = date.getFullYear();
        const monthYear = `${month}${year}`;

        try {
            if (!forecastedOrderId) {
                const counterDoc = await getDoc(doc(db, "counters", `orders_${monthYear}`));
                const currentCount = counterDoc.exists() ? counterDoc.data().count : 0;
                forecastedOrderId = `${monthYear}-${currentCount + 1}`;
            }
        } catch (err) {
            console.warn("Could not forecast order ID", err);
            forecastedOrderId = `${monthYear}-NEW`;
        }

        const normalizedOrderType = String(orderType || 'walk-in').toLowerCase();
        const commissionDocIdByType = {
            'pickme': 'commission_pickme',
            'uber-eats': 'commission_uber'
        };
        let selectedCommissionSnapshot = null;

        // Fetch latest commission only for new PickMe/Uber Eats orders.
        // Existing orders keep their stored commission snapshot.
        if (!editingOrderId && commissionDocIdByType[normalizedOrderType]) {
            try {
                const commissionDoc = await getDoc(doc(db, "settings", commissionDocIdByType[normalizedOrderType]));
                if (commissionDoc.exists()) {
                    const commissionData = commissionDoc.data();
                    const rate = Number(commissionData.value || 0);
                    const commissionAmount = Number(((Number(total) * rate) / 100).toFixed(2));
                    selectedCommissionSnapshot = {
                        platform: normalizedOrderType,
                        type: commissionData.commissionType || 'percentage',
                        rate,
                        amount: commissionAmount
                    };
                }
            } catch (err) {
                console.error("Failed to load commission settings:", err);
            }
        }

        // 2. TRIGGER PRINT IMMEDIATELY
        try {
            const printData = {
                id: forecastedOrderId,
                orderType: orderType || 'walk-in',
                items: orderItems,
                subtotal: (total + (discount || 0)).toFixed(2),
                discount: discount || 0,
                total: total,
                paymentMethod,
                amountPaid: parseFloat(amountPaid) || total,
                changeGiven: change,
                status: 'completed',
                createdAt: date,
                storeId: activeStoreId || 'default',
                ...(selectedCommissionSnapshot && { commission: selectedCommissionSnapshot }),
                ...(referenceId && { referenceId: referenceId })
            };
            printReceipt(printData, currencySymbol, storeConfig);
        } catch (printErr) {
            console.error("Auto-print failed:", printErr);
        }

        // 3. BACKGROUND UPLOAD (Transaction without await blocking UI)
        const backgroundUpload = async () => {
            try {
                await runTransaction(db, async (transaction) => {
                    let orderId = customOrderId || editingOrderId;
                    let txMonthYear;
                    let currentCreatedAt = serverTimestamp();
                    let currentCount = 0;
                    let counterRef;

                    // --- 1. READS PHASE ---
                    if (editingOrderId && orderId !== editingOrderId) {
                        const targetRef = doc(db, "orders", orderId);
                        const targetDoc = await transaction.get(targetRef);
                        if (targetDoc.exists()) {
                            throw new Error(`Order ID ${orderId} already exists. Please use a unique ID.`);
                        }
                    }

                    let oldOrderDoc = null;
                    if (editingOrderId) {
                        const oldOrderRef = doc(db, "orders", editingOrderId);
                        oldOrderDoc = await transaction.get(oldOrderRef);
                        if (!oldOrderDoc.exists()) throw new Error("Original order not found");
                    } else {
                        if (!customOrderId) {
                            txMonthYear = monthYear;
                            counterRef = doc(db, "counters", `orders_${txMonthYear}`);
                            const counterDoc = await transaction.get(counterRef);
                            if (counterDoc.exists()) {
                                currentCount = counterDoc.data().count || 0;
                            }
                        } else {
                            const targetRef = doc(db, "orders", orderId);
                            const targetDoc = await transaction.get(targetRef);
                            if (targetDoc.exists()) throw new Error(`Order ID ${orderId} already exists.`);
                            txMonthYear = orderId.split('-')[0] || 'manual';
                        }
                    }

                    const batchSnapMap = new Map();
                    for (const item of cart) {
                        if (!item.batch_id) continue;
                        const key = `${item.id}|${item.batch_id}`;
                        if (!batchSnapMap.has(key)) {
                            const batchRef = doc(db, "products", item.id, "Stock_Batches", item.batch_id);
                            const batchSnap = await transaction.get(batchRef);
                            if (!batchSnap.exists()) {
                                throw new Error(`Stock batch ${item.batch_id} not found.`);
                            }
                            batchSnapMap.set(key, batchSnap);
                        }
                    }

                    if (editingOrderId && oldOrderDoc) {
                        const oldData = oldOrderDoc.data();
                        txMonthYear = oldData.monthYear;
                        currentCreatedAt = oldData.createdAt;
                        for (const oldItem of (oldData.items || [])) {
                            if (!oldItem.batch_id) continue;
                            const key = `${oldItem.id}|${oldItem.batch_id}`;
                            if (!batchSnapMap.has(key)) {
                                const batchRef = doc(db, "products", oldItem.id, "Stock_Batches", oldItem.batch_id);
                                const batchSnap = await transaction.get(batchRef);
                                if (batchSnap.exists()) {
                                    batchSnapMap.set(key, batchSnap);
                                }
                            }
                        }
                    }

                    // --- 2. LOGIC PHASE ---
                    const batchAdjMap = new Map();

                    if (editingOrderId && oldOrderDoc) {
                        for (const oldItem of (oldOrderDoc.data().items || [])) {
                            if (!oldItem.batch_id) continue;
                            const key = `${oldItem.id}|${oldItem.batch_id}`;
                            batchAdjMap.set(key, (batchAdjMap.get(key) || 0) + oldItem.qty);
                        }
                    }

                    for (const item of cart) {
                        if (!item.batch_id) continue;
                        const key = `${item.id}|${item.batch_id}`;
                        batchAdjMap.set(key, (batchAdjMap.get(key) || 0) - item.qty);
                    }

                    for (const [key, delta] of batchAdjMap) {
                        if (delta >= 0) continue;
                        const snap = batchSnapMap.get(key);
                        if (!snap) continue;
                        const currentQty = snap.data().current_quantity;
                        if (currentQty + delta < 0) {
                            const batchId = key.split('|')[1];
                            throw new Error(`Insufficient stock for batch ${batchId}. Available: ${currentQty}`);
                        }
                    }

                    // --- 3. WRITES PHASE ---
                    if (!editingOrderId && !customOrderId && counterRef) {
                        const countData = { count: currentCount + 1 };
                        transaction.set(counterRef, countData, { merge: true });
                        transaction.set(doc(db, 'sync_queue', `${Date.now()}_UPDATE_${counterRef.id}`), {
                            action: 'UPDATE', path: counterRef.path, docId: counterRef.id, data: countData, timestamp: Date.now()
                        });
                    }
                    if (!editingOrderId && !customOrderId) {
                        orderId = `${txMonthYear}-${currentCount + 1}`;
                    }

                    for (const [key, delta] of batchAdjMap) {
                        if (delta === 0) continue;
                        const snap = batchSnapMap.get(key);
                        if (!snap) continue;
                        const [productId, batchId] = key.split('|');
                        const batchRef = doc(db, "products", productId, "Stock_Batches", batchId);
                        const newQty = Math.max(0, snap.data().current_quantity + delta);
                        const updateData = { current_quantity: newQty };
                        transaction.update(batchRef, updateData);
                        transaction.set(doc(db, 'sync_queue', `${Date.now()}_UPDATE_${batchId}`), {
                            action: 'UPDATE', path: batchRef.path, docId: batchId, data: updateData, timestamp: Date.now()
                        });
                    }

                    if (editingOrderId && orderId !== editingOrderId) {
                        transaction.delete(doc(db, "orders", editingOrderId));
                        transaction.set(doc(db, 'sync_queue', `${Date.now()}_DELETE_${editingOrderId}`), {
                            action: 'DELETE', path: `orders/${editingOrderId}`, docId: editingOrderId, data: null, timestamp: Date.now()
                        });
                    }

                    const orderRef = doc(db, "orders", orderId);
                    const orderData = {
                        id: orderId,
                        orderType: orderType || 'walk-in',
                        items: orderItems,
                        subtotal: (total + (discount || 0)).toFixed(2),
                        discount: discount || 0,
                        total: total,
                        paymentMethod,
                        amountPaid: parseFloat(amountPaid) || total,
                        changeGiven: change,
                        status: 'completed',
                        createdAt: currentCreatedAt,
                        updatedAt: serverTimestamp(),
                        monthYear: txMonthYear,
                        storeId: activeStoreId || 'default',
                        ...(editingOrderId && oldOrderDoc?.data()?.commission && { commission: oldOrderDoc.data().commission }),
                        ...(!editingOrderId && selectedCommissionSnapshot && { commission: selectedCommissionSnapshot }),
                        ...(referenceId && { referenceId: referenceId })
                    };

                    transaction.set(orderRef, orderData);
                    transaction.set(doc(db, 'sync_queue', `${Date.now()}_${editingOrderId ? 'UPDATE' : 'CREATE'}_${orderId}`), {
                        action: editingOrderId ? 'UPDATE' : 'CREATE', path: orderRef.path, docId: orderId, data: orderData, timestamp: Date.now()
                    });
                });
            } catch (err) {
                console.error("Background Order Transaction Error:", err);
                error("Background upload failed: " + (err.message || ""));
            }
        };

        // Fire and forget!
        backgroundUpload();

        // 4. CLOSE UI IMMEDIATELY
        success(editingOrderId ? "Order updated and printing!" : "Order completed and printing!");
        onOrderComplete();
        onClose();
        setLoading(false);
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-none shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[90vh]">

                {/* Header */}
                <div className="p-6 bg-gray-50 border-b border-gray-100 flex justify-between items-start">
                    <div>
                        <h2 className="text-xl font-bold text-gray-900 mb-1">Checkout</h2>
                        <div className="flex items-center gap-2 text-sm text-gray-500">
                            <span>{cart.length} items</span>
                            <span className="w-1 h-1 bg-gray-300 rounded-full"></span>
                            <span className="text-purple-600 font-semibold flex items-center gap-1">
                                📍 Store: {activeStoreName || 'Default'}
                            </span>
                        </div>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
                        <X size={24} />
                    </button>
                </div>

                {/* Body */}
                <div className="p-6 space-y-6 flex-1 overflow-y-auto">
                    {/* Total Display */}
                    <div className="text-center py-4 bg-purple-50 rounded-xl border border-purple-100">
                        <p className="text-sm text-purple-600 font-medium uppercase tracking-wider">Total Amount</p>
                        <p className="text-4xl font-bold text-purple-700 mt-1">{currencySymbol}{total.toFixed(2)}</p>
                    </div>

                    {/* Payment Method */}
                    <div className="space-y-3">
                        <label className="text-sm font-medium text-gray-700">Payment Method</label>
                        <div className="grid grid-cols-2 gap-4">
                            <button
                                onClick={() => setPaymentMethod('cash')}
                                className={`flex flex-col items-center justify-center p-4 rounded-xl border-2 transition-all
                                    ${paymentMethod === 'cash'
                                        ? 'border-green-500 bg-green-50 text-green-700'
                                        : 'border-gray-200 hover:border-gray-300 text-gray-600'}
                                `}
                            >
                                <Banknote size={24} className="mb-2" />
                                <span className="font-semibold">Cash</span>
                            </button>
                            <button
                                onClick={() => setPaymentMethod('card')}
                                className={`flex flex-col items-center justify-center p-4 rounded-xl border-2 transition-all
                                    ${paymentMethod === 'card'
                                        ? 'border-blue-500 bg-blue-50 text-blue-700'
                                        : 'border-gray-200 hover:border-gray-300 text-gray-600'}
                                `}
                            >
                                <CreditCard size={24} className="mb-2" />
                                <span className="font-semibold">Card</span>
                            </button>
                        </div>
                    </div>

                    {/* Cash Input */}
                    {paymentMethod === 'cash' && (
                        <div className="space-y-4 animate-in slide-in-from-top-2">
                            <div className="relative">
                                <span className="absolute left-6 top-1/2 -translate-y-1/2 text-3xl font-bold text-gray-400 select-none">
                                    {currencySymbol}
                                </span>
                                <Input
                                    label="Cash Received"
                                    type="number"
                                    value={amountPaid}
                                    onChange={(e) => setAmountPaid(e.target.value)}
                                    autoFocus
                                    className="h-16 text-3xl font-mono text-center tracking-widest text-green-700 font-bold pl-12"
                                    min={0}
                                />
                            </div>

                            <div className="flex justify-between items-center p-4 bg-gray-50 rounded-xl">
                                <span className="font-medium text-gray-600">Change Due:</span>
                                <span className={`text-xl font-bold font-mono ${change < 0 ? 'text-gray-400' : 'text-green-600'}`}>
                                    {currencySymbol}{Math.max(0, change).toFixed(2)}
                                </span>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="p-6 border-t border-gray-100 bg-gray-50/50">
                    <Button
                        onClick={handleProcessOrder}
                        isLoading={loading}
                        className="w-full h-14 text-lg bg-green-600 hover:bg-green-700 shadow-lg shadow-green-200"
                        disabled={paymentMethod === 'cash' && (parseFloat(amountPaid) || 0) < total}
                    >
                        {loading ? 'Processing...' : `Complete Payment`}
                        {!loading && <CheckCircle size={20} className="ml-2" />}
                    </Button>
                </div>
            </div>
        </div>
    );
};

export default CheckoutModal;
