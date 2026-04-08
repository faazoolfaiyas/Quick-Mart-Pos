import React, { useState, useEffect } from 'react';
import { X, Save, Edit, Calendar, Truck, Tag, DollarSign, ArchiveRestore, CheckCircle2 } from 'lucide-react';
import { collection, getDocs, query, orderBy, doc } from 'firebase/firestore';
import { updateDocSync } from '../../../db/syncWrapper';
import { db } from '../../../db/firebase';
import { useToast } from '../../context/ToastContext';
import Input from '../ui/Input';
import Button from '../ui/Button';
import { useSettings } from '../../context/SettingsContext';

const EditStockModal = ({ isOpen, onClose, batch, product }) => {
    const { currencySymbol } = useSettings();
    const { success, error: showError } = useToast();
    const [loading, setLoading] = useState(false);

    // Dropdown Data
    const [suppliers, setSuppliers] = useState([]);
    const [sizes, setSizes] = useState([]);

    // Form State
    const [formData, setFormData] = useState({
        mfd: '',
        exp: '',
        supplier: '',
        size: 'N/A',
        cost_price: '',
        selling_price: '',
        current_quantity: '',
        initial_quantity: ''
    });

    useEffect(() => {
        if (!isOpen || !batch) return;

        const fetchData = async () => {
            try {
                // Fetch Suppliers
                const supQuery = query(collection(db, "suppliers"), orderBy("name"));
                const supSnap = await getDocs(supQuery);
                setSuppliers(supSnap.docs.map(doc => doc.data().name));

                // Fetch Sizes
                const sizeQuery = query(collection(db, "sizes"), orderBy("name"));
                const sizeSnap = await getDocs(sizeQuery);
                setSizes(sizeSnap.docs.map(doc => doc.data().name));
            } catch (err) {
                console.error("Error fetching context data:", err);
            }
        };
        fetchData();

        // Initialize form with batch data
        setFormData({
            mfd: batch.mfd || '',
            exp: batch.exp || '',
            supplier: batch.supplier || '',
            size: batch.size || 'N/A',
            cost_price: batch.cost_price?.toString() || '',
            selling_price: batch.selling_price?.toString() || '',
            current_quantity: batch.current_quantity?.toString() || '',
            initial_quantity: batch.initial_quantity?.toString() || ''
        });
    }, [isOpen, batch]);

    const handleChange = (e) => {
        const { id, value } = e.target;
        setFormData(prev => ({ ...prev, [id]: value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!product || !batch) {
            showError("Missing product or batch data.");
            return;
        }

        const costPrice = parseFloat(formData.cost_price) || 0;
        const sellingPrice = parseFloat(formData.selling_price) || 0;
        if (sellingPrice < costPrice) {
            showError("Selling price cannot be less than cost price.");
            return;
        }

        setLoading(true);

        try {
            const batchRef = doc(db, 'products', product.id, 'Stock_Batches', batch.id);

            await updateDocSync(batchRef, {
                mfd: formData.mfd || null,
                exp: formData.exp || null,
                supplier: formData.supplier,
                size: formData.size,
                cost_price: costPrice,
                selling_price: sellingPrice,
                current_quantity: parseInt(formData.current_quantity) || 0,
                initial_quantity: parseInt(formData.initial_quantity) || 0
            });

            success(`Batch ${batch.stock_id} updated successfully!`);
            onClose();
        } catch (err) {
            console.error("Error updating batch:", err);
            showError("Failed to update stock batch.");
        } finally {
            setLoading(false);
        }
    };

    if (!isOpen || !batch) return null;

    return (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col md:flex-row max-h-[85vh]">

                {/* Left Side: Info Area */}
                <div className="w-full md:w-1/3 bg-blue-50/50 p-6 md:p-8 flex flex-col border-b md:border-b-0 md:border-r border-gray-100 relative items-center justify-center text-center">
                    <button onClick={onClose} className="absolute top-6 left-6 md:hidden text-gray-400 hover:text-gray-900 transition-colors p-2 bg-white rounded-full shadow-sm">
                        <X size={20} />
                    </button>

                    <div className="p-4 bg-blue-100 rounded-full text-blue-600 shadow-sm mb-6">
                        <Edit size={48} />
                    </div>
                    <h2 className="text-2xl font-bold text-gray-800">
                        Edit Stock Batch
                    </h2>
                    <p className="text-sm text-gray-500 mt-4 leading-relaxed px-4">
                        Modify tracking, pricing, and stock quantity for batch <span className="font-mono text-purple-600 bg-purple-50 px-1 rounded">{batch.stock_id}</span>.
                    </p>
                </div>

                {/* Right Side: Form Area */}
                <div className="w-full md:w-2/3 flex flex-col bg-[#FDFDFD]">
                    <div className="p-6 md:p-8 border-b border-gray-50 flex justify-between items-center hidden md:flex backdrop-blur-md bg-white/50 sticky top-0 z-10">
                        <div>
                            <h3 className="text-lg font-semibold text-gray-800">Batch Details</h3>
                            <p className="text-xs text-gray-500">{product.name}</p>
                        </div>
                        <button onClick={onClose} className="text-gray-400 hover:text-gray-900 transition-colors p-2 bg-gray-50 hover:bg-gray-100 rounded-full">
                            <X size={20} />
                        </button>
                    </div>

                    <div className="p-6 md:p-8 overflow-y-auto flex-1">
                        <form id="editStockForm" onSubmit={handleSubmit} className="space-y-6">

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                {/* MFD */}
                                <div className="space-y-1 relative">
                                    <Input
                                        id="mfd"
                                        type="date"
                                        label="Manufacture Date"
                                        value={formData.mfd}
                                        onChange={handleChange}
                                        className="h-12 border-gray-200"
                                        icon={Calendar}
                                    />
                                </div>

                                {/* EXP */}
                                <div className="space-y-1 relative">
                                    <Input
                                        id="exp"
                                        type="date"
                                        label="Expiry Date"
                                        value={formData.exp}
                                        onChange={handleChange}
                                        className="h-12 border-gray-200"
                                        icon={Calendar}
                                    />
                                </div>

                                {/* Supplier Dropdown */}
                                <div className="relative">
                                    <label htmlFor="supplier" className="absolute -top-2 left-2 inline-block bg-white px-1 text-xs font-semibold text-gray-600 z-10">
                                        Supplier
                                    </label>
                                    <select
                                        id="supplier"
                                        value={formData.supplier}
                                        onChange={handleChange}
                                        className="w-full h-12 px-10 py-2 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500 transition-all text-gray-800 text-sm appearance-none"
                                    >
                                        <option value="">Select Supplier</option>
                                        {suppliers.map((sup, idx) => (
                                            <option key={idx} value={sup}>{sup}</option>
                                        ))}
                                    </select>
                                    <Truck size={18} className="absolute left-3 top-3.5 text-gray-400 pointer-events-none" />
                                </div>

                                {/* Size Dropdown */}
                                <div className="relative">
                                    <label htmlFor="size" className="absolute -top-2 left-2 inline-block bg-white px-1 text-xs font-semibold text-gray-600 z-10">
                                        Size Variant
                                    </label>
                                    <select
                                        id="size"
                                        value={formData.size}
                                        onChange={handleChange}
                                        className="w-full h-12 px-10 py-2 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500 transition-all text-gray-800 text-sm appearance-none"
                                    >
                                        <option value="N/A">N/A</option>
                                        {sizes.map((size, idx) => (
                                            <option key={idx} value={size}>{size}</option>
                                        ))}
                                    </select>
                                    <Tag size={18} className="absolute left-3 top-3.5 text-gray-400 pointer-events-none" />
                                </div>

                                {/* Cost Price */}
                                <div className="space-y-1 relative">
                                    <Input
                                        id="cost_price"
                                        type="number"
                                        label={`Cost Price (${currencySymbol})`}
                                        value={formData.cost_price}
                                        onChange={handleChange}
                                        required
                                        min="0"
                                        step="0.01"
                                        className="h-12 border-gray-200"
                                        icon={DollarSign}
                                    />
                                </div>

                                {/* Selling Price */}
                                <div className="space-y-1 relative">
                                    <Input
                                        id="selling_price"
                                        type="number"
                                        label={`Selling Price (${currencySymbol})`}
                                        value={formData.selling_price}
                                        onChange={handleChange}
                                        required
                                        min="0"
                                        step="0.01"
                                        className="h-12 border-gray-200"
                                        icon={DollarSign}
                                    />
                                </div>

                                {/* Current Quantity */}
                                <div className="space-y-1 relative">
                                    <Input
                                        id="current_quantity"
                                        type="number"
                                        label="In Stock Quantity"
                                        value={formData.current_quantity}
                                        onChange={handleChange}
                                        required
                                        min="0"
                                        className="h-12 border-gray-200 bg-blue-50/30"
                                        icon={ArchiveRestore}
                                    />
                                </div>

                                {/* Initial Quantity */}
                                <div className="space-y-1 relative">
                                    <Input
                                        id="initial_quantity"
                                        type="number"
                                        label="Initial (Received) Quantity"
                                        value={formData.initial_quantity}
                                        onChange={handleChange}
                                        required
                                        min="0"
                                        className="h-12 border-gray-200 text-gray-500"
                                        icon={ArchiveRestore}
                                    />
                                </div>
                            </div>
                        </form>
                    </div>

                    <div className="p-6 border-t border-gray-100 flex justify-end gap-3 bg-gray-50/50 mt-auto">
                        <Button type="button" variant="secondary" onClick={onClose} disabled={loading} className="px-6 h-11 border border-gray-200 hover:bg-white shadow-sm">
                            Cancel
                        </Button>
                        <Button type="submit" form="editStockForm" isLoading={loading} className="px-8 h-11 bg-blue-600 hover:bg-blue-700 shadow-md shadow-blue-200">
                            <Save size={18} className="mr-2" />
                            Save Changes
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default EditStockModal;
