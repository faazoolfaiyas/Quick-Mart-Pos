import React, { useState, useEffect } from 'react';
import { X, Save, Loader2, Package, Barcode, Layers, Scale } from 'lucide-react';
import { collection, doc, serverTimestamp, getDocs, query, orderBy } from 'firebase/firestore';
import { addDocSync, updateDocSync } from '../../../db/syncWrapper';
import { db } from '../../../db/firebase';
import { useToast } from '../../context/ToastContext';
import Input from '../ui/Input';
import Button from '../ui/Button';

const ProductActionModal = ({ isOpen, onClose, productToEdit = null }) => {
    const { success, error } = useToast();
    const [loading, setLoading] = useState(false);

    // Lists for dropdowns
    const [categories, setCategories] = useState([]);

    // Master Product Form State
    const [formData, setFormData] = useState({
        name: '',
        master_barcode: '',
        category: '',
        unit_type: 'pieces'
    });

    const unitTypes = ['pieces', 'bottles', 'boxes', 'packets', 'cans', 'sachets'];

    // Fetch Categories
    useEffect(() => {
        if (!isOpen) return;
        const fetchCategories = async () => {
            try {
                const catQuery = query(collection(db, "categories"), orderBy("name"));
                const catSnap = await getDocs(catQuery);
                setCategories(catSnap.docs.map(doc => doc.data().name));
            } catch (err) {
                console.error("Error fetching categories:", err);
            }
        };
        fetchCategories();
    }, [isOpen]);

    // Load data if editing
    useEffect(() => {
        if (productToEdit) {
            setFormData({
                name: productToEdit.name || '',
                master_barcode: productToEdit.master_barcode || productToEdit.barcode || '', // Fallback to old barcode field
                category: productToEdit.category || '',
                unit_type: productToEdit.unit_type || 'pieces'
            });
        } else {
            // Reset form for new product
            setFormData({
                name: '',
                master_barcode: '',
                category: '',
                unit_type: 'pieces'
            });
        }
    }, [productToEdit, isOpen]);

    const handleChange = (e) => {
        const { id, value } = e.target;
        setFormData(prev => ({ ...prev, [id]: value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);

        try {
            const productData = {
                name: formData.name.trim(),
                master_barcode: formData.master_barcode.trim(),
                category: formData.category,
                unit_type: formData.unit_type,
                updatedAt: serverTimestamp()
            };

            if (productToEdit) {
                // Update existing
                await updateDocSync(doc(db, "products", productToEdit.id), productData);
                success("Product updated successfully");
            } else {
                // Create new
                await addDocSync(collection(db, "products"), {
                    ...productData,
                    createdAt: serverTimestamp()
                });
                success("Product added successfully");
            }
            onClose();
        } catch (err) {
            console.error("Error saving product:", err);
            error("Failed to save product");
        } finally {
            setLoading(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col md:flex-row max-h-[85vh]">

                {/* Left Side: Info / Branding Area */}
                <div className="w-full md:w-1/3 bg-gray-50/80 p-6 md:p-8 flex flex-col border-b md:border-b-0 md:border-r border-gray-100 relative items-center justify-center text-center">
                    <button onClick={onClose} className="absolute top-6 left-6 md:hidden text-gray-400 hover:text-gray-900 transition-colors p-2 bg-white rounded-full shadow-sm">
                        <X size={20} />
                    </button>

                    <div className="p-4 bg-purple-100 rounded-full text-purple-600 shadow-sm mb-6">
                        <Package size={48} />
                    </div>
                    <h2 className="text-2xl font-bold text-gray-800">
                        {productToEdit ? 'Edit Master Product' : 'Register Master Product'}
                    </h2>
                    <p className="text-sm text-gray-500 mt-4 leading-relaxed px-4">
                        Master Products define the core details of an item (like name, category, and unit). Pricing, stock quantities, and expiry dates are managed separately through batches!
                    </p>
                </div>

                {/* Right Side: Form Area */}
                <div className="w-full md:w-2/3 flex flex-col bg-[#FDFDFD]">
                    <div className="p-6 md:p-8 border-b border-gray-50 flex justify-between items-center hidden md:flex backdrop-blur-md bg-white/50 sticky top-0 z-10">
                        <h3 className="text-lg font-semibold text-gray-800">Product Details</h3>
                        <button onClick={onClose} className="text-gray-400 hover:text-gray-900 transition-colors p-2 bg-gray-50 hover:bg-gray-100 rounded-full">
                            <X size={20} />
                        </button>
                    </div>

                    <div className="p-6 md:p-8 overflow-y-auto flex-1">
                        <form id="productForm" onSubmit={handleSubmit} className="space-y-6">

                            <div className="space-y-5">
                                <div className="space-y-1">
                                    <Input
                                        id="name"
                                        label="Base Product Name"
                                        placeholder="e.g., Kist Strawberry Jam 500g"
                                        value={formData.name}
                                        onChange={handleChange}
                                        required
                                        autoFocus
                                        className="h-12 border-gray-200"
                                        icon={Package}
                                    />
                                </div>

                                <div className="space-y-1 relative">
                                    <Input
                                        id="master_barcode"
                                        label="Manufacturer Barcode (Optional)"
                                        placeholder="Scan or enter barcode"
                                        value={formData.master_barcode}
                                        onChange={handleChange}
                                        className="h-12 border-gray-200"
                                        icon={Barcode}
                                    />
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    {/* Category Dropdown */}
                                    <div className="relative">
                                        <label htmlFor="category" className="absolute -top-2 left-2 inline-block bg-white px-1 text-xs font-semibold text-gray-600">
                                            Category
                                        </label>
                                        <select
                                            id="category"
                                            value={formData.category}
                                            onChange={handleChange}
                                            className="w-full h-12 px-10 py-2 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-100 focus:border-purple-500 transition-all text-gray-800 text-sm appearance-none"
                                        >
                                            <option value="">Select Category</option>
                                            {categories.map((cat, idx) => (
                                                <option key={idx} value={cat}>{cat}</option>
                                            ))}
                                        </select>
                                        <Layers size={18} className="absolute left-3 top-3.5 text-gray-400 pointer-events-none" />
                                    </div>

                                    {/* Unit Type Dropdown */}
                                    <div className="relative">
                                        <label htmlFor="unit_type" className="absolute -top-2 left-2 inline-block bg-white px-1 text-xs font-semibold text-gray-600">
                                            Unit Type
                                        </label>
                                        <select
                                            id="unit_type"
                                            value={formData.unit_type}
                                            onChange={handleChange}
                                            className="w-full h-12 px-10 py-2 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-100 focus:border-purple-500 transition-all text-gray-800 text-sm appearance-none"
                                        >
                                            {unitTypes.map((unit, idx) => (
                                                <option key={idx} value={unit}>{unit.toUpperCase()}</option>
                                            ))}
                                        </select>
                                        <Scale size={18} className="absolute left-3 top-3.5 text-gray-400 pointer-events-none" />
                                    </div>
                                </div>
                            </div>
                        </form>
                    </div>

                    <div className="p-6 border-t border-gray-100 flex justify-end gap-3 bg-gray-50/50 mt-auto">
                        <Button type="button" variant="secondary" onClick={onClose} disabled={loading} className="px-6 h-11 border border-gray-200 hover:bg-white shadow-sm">
                            Cancel
                        </Button>
                        <Button type="submit" form="productForm" isLoading={loading} className="px-8 h-11 bg-purple-600 hover:bg-purple-700 shadow-md shadow-purple-200">
                            <Save size={18} className="mr-2" />
                            {productToEdit ? 'Save Changes' : 'Register Product'}
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ProductActionModal;
