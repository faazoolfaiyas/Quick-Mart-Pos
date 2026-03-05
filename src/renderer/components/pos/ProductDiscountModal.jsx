import React, { useState, useEffect } from 'react';
import { X, Percent, Banknote, Edit3 } from 'lucide-react';
import Button from '../ui/Button';

const ProductDiscountModal = ({ isOpen, onClose, item, onApply, currencySymbol = '$' }) => {
    const [mode, setMode] = useState('discount'); // 'discount' or 'price'
    const [discountType, setDiscountType] = useState('amount'); // 'amount' or 'percent'
    const [discountValue, setDiscountValue] = useState('');
    const [newPrice, setNewPrice] = useState('');

    useEffect(() => {
        if (isOpen && item) {
            // Reset to defaults or load existing
            if (item.customPrice !== undefined && item.customPrice !== null) {
                setMode('price');
                setNewPrice(item.customPrice.toString());
                setDiscountValue('');
                setDiscountType('amount');
            } else if (item.discountAmount > 0) {
                setMode('discount');
                setDiscountType('amount');
                setDiscountValue(item.discountAmount.toString());
                setNewPrice('');
            } else if (item.discountPercent > 0) {
                setMode('discount');
                setDiscountType('percent');
                setDiscountValue(item.discountPercent.toString());
                setNewPrice('');
            } else {
                setMode('discount');
                setDiscountType('amount');
                setDiscountValue('');
                setNewPrice('');
            }
        }
    }, [isOpen, item]);

    if (!isOpen || !item) return null;

    const basePrice = item.price;

    const calculatePreviewNewPrice = () => {
        if (mode === 'price') {
            return parseFloat(newPrice) || 0;
        } else {
            const v = parseFloat(discountValue) || 0;
            if (discountType === 'amount') {
                return Math.max(0, basePrice - v);
            } else {
                return Math.max(0, basePrice - (basePrice * (v / 100)));
            }
        }
    };

    const handleApply = () => {
        const updatedItem = { ...item };

        // Remove old overrides
        delete updatedItem.customPrice;
        delete updatedItem.discountAmount;
        delete updatedItem.discountPercent;

        if (mode === 'price') {
            const p = parseFloat(newPrice);
            if (!isNaN(p) && p !== basePrice) {
                updatedItem.customPrice = p;
            }
        } else {
            const v = parseFloat(discountValue);
            if (!isNaN(v) && v > 0) {
                if (discountType === 'amount') {
                    updatedItem.discountAmount = v;
                } else {
                    updatedItem.discountPercent = v;
                    updatedItem.discountAmount = basePrice * (v / 100);
                }
            }
        }

        onApply(updatedItem);
    };

    const handleClear = () => {
        const updatedItem = { ...item };
        delete updatedItem.customPrice;
        delete updatedItem.discountAmount;
        delete updatedItem.discountPercent;
        onApply(updatedItem);
    }

    const previewPrice = calculatePreviewNewPrice();

    return (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden flex flex-col scale-in-center">

                {/* Header */}
                <div className="p-4 bg-gray-50 border-b border-gray-100 flex justify-between items-center relative">
                    <div>
                        <h2 className="text-lg font-bold text-gray-900 line-clamp-1">{item.name}</h2>
                        <p className="text-xs text-gray-500 font-mono">Original: {currencySymbol}{Number(basePrice).toFixed(2)}</p>
                    </div>
                    <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-200 rounded-full transition-colors">
                        <X size={20} />
                    </button>
                </div>

                {/* Body */}
                <div className="p-5 space-y-5">

                    {/* Mode selector */}
                    <div className="flex bg-gray-100 p-1 rounded-xl">
                        <button
                            onClick={() => setMode('discount')}
                            className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-semibold transition-all ${mode === 'discount' ? 'bg-white text-purple-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                        >
                            <Percent size={16} /> Discount
                        </button>
                        <button
                            onClick={() => setMode('price')}
                            className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-semibold transition-all ${mode === 'price' ? 'bg-white text-purple-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                        >
                            <Edit3 size={16} /> Adjust Price
                        </button>
                    </div>

                    {mode === 'discount' ? (
                        <div className="space-y-3 animate-in fade-in slide-in-from-left-4 duration-300">
                            <label className="text-sm font-semibold text-gray-700 block">Discount Value (Per Item)</label>

                            <div className="flex bg-gray-50 rounded-xl overflow-hidden border border-gray-200 focus-within:ring-2 focus-within:ring-purple-100 focus-within:border-purple-500 transition-all">
                                {/* Format Toggle */}
                                <div className="flex border-r border-gray-200">
                                    <button
                                        onClick={() => { setDiscountType('amount'); setDiscountValue(''); }}
                                        className={`px-3 py-3 font-bold text-sm transition-colors ${discountType === 'amount' ? 'bg-purple-100 text-purple-700' : 'text-gray-500 hover:bg-gray-200'}`}
                                    >
                                        {currencySymbol}
                                    </button>
                                    <button
                                        onClick={() => { setDiscountType('percent'); setDiscountValue(''); }}
                                        className={`px-3 py-3 font-bold text-sm transition-colors ${discountType === 'percent' ? 'bg-purple-100 text-purple-700' : 'text-gray-500 hover:bg-gray-200'}`}
                                    >
                                        %
                                    </button>
                                </div>
                                <input
                                    type="number"
                                    value={discountValue}
                                    onChange={(e) => setDiscountValue(Math.max(0, parseFloat(e.target.value) || '').toString())}
                                    placeholder={discountType === 'amount' ? "0.00" : "0"}
                                    min="0"
                                    className="flex-1 bg-transparent px-4 py-3 font-mono text-lg font-bold text-gray-800 focus:outline-none"
                                />
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-3 animate-in fade-in slide-in-from-right-4 duration-300">
                            <label className="text-sm font-semibold text-gray-700 block">New Price (Per Item)</label>
                            <div className="relative">
                                <Banknote className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                                <input
                                    type="number"
                                    value={newPrice}
                                    onChange={(e) => setNewPrice(Math.max(0, parseFloat(e.target.value) || '').toString())}
                                    placeholder={basePrice.toFixed(2)}
                                    min="0"
                                    className="w-full pl-12 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-100 focus:border-purple-500 transition-all text-gray-800 text-lg font-mono font-bold"
                                />
                            </div>
                        </div>
                    )}

                    {/* Preview Box */}
                    <div className="bg-purple-50 p-4 rounded-xl border border-purple-100 flex justify-between items-center">
                        <span className="text-sm text-purple-600 font-semibold">Effective Price:</span>
                        <div className="text-right">
                            <span className="text-xl font-bold text-purple-700">{currencySymbol}{previewPrice.toFixed(2)}</span>
                        </div>
                    </div>

                </div>

                {/* Footer */}
                <div className="p-4 border-t border-gray-100 bg-gray-50 flex gap-3">
                    <Button variant="outline" onClick={handleClear} className="flex-1 text-red-600 hover:bg-red-50 hover:border-red-200">
                        Clear Offset
                    </Button>
                    <Button onClick={handleApply} className="flex-1 bg-purple-600 hover:bg-purple-700">
                        Apply Update
                    </Button>
                </div>
            </div>
        </div>
    );
};

export default ProductDiscountModal;
