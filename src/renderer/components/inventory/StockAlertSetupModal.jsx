import React, { useState, useEffect } from 'react';
import { X, Save, Bell } from 'lucide-react';
import { doc } from 'firebase/firestore';
import { updateDocSync } from '../../../db/syncWrapper';
import { db } from '../../../db/firebase';
import { useToast } from '../../context/ToastContext';
import Button from '../ui/Button';
import Input from '../ui/Input';

const StockAlertSetupModal = ({ isOpen, onClose, product, batches }) => {
    const { success, error: showError } = useToast();
    const [loading, setLoading] = useState(false);

    // Derived distinct sizes from all batches (active or empty)
    const [distinctSizes, setDistinctSizes] = useState([]);

    // Store alerts as { "sizeName": thresholdNumber }
    const [alerts, setAlerts] = useState({});

    useEffect(() => {
        if (!isOpen || !product || !batches) return;

        // 1. Get distinct sizes taking part in this product's history
        const sizesList = [...new Set(batches.map(b => b.size || 'N/A').filter(Boolean))];
        setDistinctSizes(sizesList.sort());

        // 2. Load existing size alerts mapped from product, fallback to product.minStock if no size Alert is set
        const existingAlerts = product.sizeAlerts || {};

        const initialForm = {};
        sizesList.forEach(size => {
            initialForm[size] = existingAlerts[size] !== undefined ? existingAlerts[size] : (product.minStock || 5);
        });

        setAlerts(initialForm);
    }, [isOpen, product, batches]);

    const handleAlertChange = (size, value) => {
        setAlerts(prev => ({
            ...prev,
            [size]: value === '' ? '' : Math.max(0, parseInt(value))
        }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);

        try {
            // Clean up the alerts payload (ensure all are numbers)
            const payload = {};
            Object.entries(alerts).forEach(([size, val]) => {
                payload[size] = parseInt(val) || 0;
            });

            const productRef = doc(db, 'products', product.id);
            await updateDocSync(productRef, {
                sizeAlerts: payload
            });

            success('Size-based stock alerts updated successfully!');
            onClose();
        } catch (err) {
            console.error("Error saving size alerts:", err);
            showError("Failed to save stock alerts.");
        } finally {
            setLoading(false);
        }
    };

    if (!isOpen || !product) return null;

    return (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[85vh]">

                {/* Header */}
                <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-orange-100 text-orange-600 rounded-lg">
                            <Bell size={20} />
                        </div>
                        <div>
                            <h3 className="font-bold text-gray-800">Set Stock Alerts</h3>
                            <p className="text-xs text-gray-500 mt-0.5">{product.name}</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-900 transition-colors p-1.5 hover:bg-gray-100 rounded-full">
                        <X size={18} />
                    </button>
                </div>

                {/* Body */}
                <div className="p-6 overflow-y-auto">
                    <p className="text-sm text-gray-600 mb-6 leading-relaxed">
                        Specify the minimum stock warning threshold for each individual size variant available for this product.
                    </p>

                    <form id="alertForm" onSubmit={handleSubmit} className="space-y-4">
                        {distinctSizes.length === 0 ? (
                            <div className="text-center text-gray-400 py-4 text-sm">
                                No inventory received yet for this product.
                            </div>
                        ) : (
                            distinctSizes.map(size => (
                                <div key={size} className="flex items-center justify-between gap-4 p-3 bg-gray-50 border border-gray-100 rounded-xl">
                                    <span className="font-semibold text-gray-700 text-sm">
                                        Size: <span className="bg-white px-2 py-0.5 rounded border border-gray-200 text-purple-700 ml-1">{size}</span>
                                    </span>
                                    <div className="w-24">
                                        <Input
                                            type="number"
                                            min="0"
                                            value={alerts[size]}
                                            onChange={(e) => handleAlertChange(size, e.target.value)}
                                            className="h-9 text-center"
                                            required
                                        />
                                    </div>
                                </div>
                            ))
                        )}
                    </form>
                </div>

                {/* Footer */}
                <div className="p-4 border-t border-gray-100 flex justify-end gap-3 bg-gray-50 shrink-0">
                    <Button type="button" variant="secondary" onClick={onClose} disabled={loading} className="px-4 py-2 text-sm">
                        Cancel
                    </Button>
                    <Button type="submit" form="alertForm" isLoading={loading} className="px-6 py-2 text-sm bg-orange-500 hover:bg-orange-600 shadow-md shadow-orange-200">
                        <Save size={16} className="mr-2" />
                        Save Alerts
                    </Button>
                </div>

            </div>
        </div>
    );
};

export default StockAlertSetupModal;
