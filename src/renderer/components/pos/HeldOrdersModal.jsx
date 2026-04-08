import React, { useState, useEffect } from 'react';
import { collection, query, orderBy, onSnapshot, doc } from 'firebase/firestore';
import { deleteDocSync } from '../../../db/syncWrapper';
import { db } from '../../../db/firebase';
import { X, Clock, Trash2, RefreshCw, ShoppingCart } from 'lucide-react';
import Button from '../ui/Button';
import { useToast } from '../../context/ToastContext';

const HeldOrdersModal = ({ isOpen, onClose, onRestore }) => {
    const { success, error } = useToast();
    const [heldOrders, setHeldOrders] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!isOpen) return;

        const q = query(collection(db, "held_orders"), orderBy("heldAt", "desc"));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const orders = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            setHeldOrders(orders);
            setLoading(false);
        }, (err) => {
            console.error("Error fetching held orders:", err);
            setLoading(false);
        });

        return () => unsubscribe();
    }, [isOpen]);

    const handleDelete = async (orderId) => {
        if (window.confirm("Discard this held order?")) {
            try {
                await deleteDocSync(doc(db, "held_orders", orderId));
                success("Held order discarded");
            } catch (err) {
                console.error("Error deleting held order:", err);
                error("Failed to discard order");
            }
        }
    };

    const handleRestore = async (order) => {
        try {
            onRestore(order.items);
            await deleteDocSync(doc(db, "held_orders", order.id));
            success("Order restored to cart");
            onClose();
        } catch (err) {
            console.error("Error restoring order:", err);
            error("Failed to restore order");
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[80vh]">
                <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                    <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                        <Clock size={20} className="text-orange-500" />
                        Held Orders
                    </h2>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
                        <X size={20} />
                    </button>
                </div>

                <div className="p-4 overflow-y-auto flex-1 bg-gray-50/50 space-y-3">
                    {loading ? (
                        <div className="text-center py-8 text-gray-500">Loading...</div>
                    ) : heldOrders.length === 0 ? (
                        <div className="text-center py-12 text-gray-400 flex flex-col items-center">
                            <ShoppingCart size={48} className="mb-2 opacity-50" />
                            <p>No held orders found</p>
                        </div>
                    ) : (
                        heldOrders.map(order => (
                            <div key={order.id} className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex flex-col sm:flex-row justify-between gap-4">
                                <div className="flex-1">
                                    <div className="flex items-center gap-2 text-sm text-gray-500 mb-1">
                                        <Clock size={14} />
                                        {order.heldAt?.seconds ? new Date(order.heldAt.seconds * 1000).toLocaleString() : 'Just now'}
                                    </div>
                                    <div className="font-bold text-gray-800 text-lg mb-1">
                                        Total: {order.total.toFixed(2)}
                                    </div>
                                    <div className="text-sm text-gray-600">
                                        {order.items.length} items
                                        {order.note && <span className="ml-2 italic text-gray-400">- "{order.note}"</span>}
                                    </div>
                                    <div className="mt-2 text-xs text-gray-400 truncate max-w-md">
                                        {order.items.map(i => i.name).join(', ')}
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        onClick={() => handleRestore(order)}
                                        className="flex items-center gap-2 px-4 py-2 bg-purple-50 text-purple-700 rounded-lg hover:bg-purple-100 transition-colors font-medium"
                                    >
                                        <RefreshCw size={16} />
                                        Restore
                                    </button>
                                    <button
                                        onClick={() => handleDelete(order.id)}
                                        className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                                        title="Discard"
                                    >
                                        <Trash2 size={18} />
                                    </button>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
};

export default HeldOrdersModal;
