import React, { useState, useEffect, useRef } from 'react';
import { X, Save, ArrowDownToLine, PackageSearch, Calendar, Truck, Tag, DollarSign, ArchiveRestore, CheckCircle2 } from 'lucide-react';
import { collection, getDocs, query, orderBy, doc, serverTimestamp } from 'firebase/firestore';
import { setDocSync } from '../../../db/syncWrapper';
import { db } from '../../../db/firebase';
import { useToast } from '../../context/ToastContext';
import Input from '../ui/Input';
import Button from '../ui/Button';
import { generateStockID } from '../../utils/inventory';
import { useSettings } from '../../context/SettingsContext';

const AddStockModal = ({ isOpen, onClose, initialProduct = null }) => {
    const { currencySymbol } = useSettings();
    const { success, error: showError } = useToast();
    const [loading, setLoading] = useState(false);

    // Dropdown Data
    const [masterProducts, setMasterProducts] = useState([]);
    const [suppliers, setSuppliers] = useState([]);
    const [sizes, setSizes] = useState([]);

    // Product search state
    const [productQuery, setProductQuery] = useState('');
    const [selectedProduct, setSelectedProduct] = useState(null); // { id, name, master_barcode }
    const [showDropdown, setShowDropdown] = useState(false);
    const searchRef = useRef(null);

    // Form State
    const [formData, setFormData] = useState({
        mfd: '',
        exp: '',
        supplier: '',
        size: 'N/A',
        cost_price: '',
        selling_price: '',
        initial_quantity: ''
    });

    useEffect(() => {
        if (!isOpen) return;

        const fetchData = async () => {
            try {
                // Fetch Master Products
                const prodQuery = query(collection(db, "products"), orderBy("name"));
                const prodSnap = await getDocs(prodQuery);
                setMasterProducts(prodSnap.docs.map(d => ({ id: d.id, ...d.data() })));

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

        // Reset on open
        setProductQuery(initialProduct ? initialProduct.name : '');
        setSelectedProduct(initialProduct);
        setShowDropdown(false);
        setFormData({
            mfd: '',
            exp: '',
            supplier: '',
            size: 'N/A',
            cost_price: '',
            selling_price: '',
            initial_quantity: ''
        });
    }, [isOpen, initialProduct]);

    const handleChange = (e) => {
        const { id, value } = e.target;
        setFormData(prev => ({ ...prev, [id]: value }));
    };

    // Filtered products based on search query
    const filteredProducts = masterProducts.filter(p => {
        const q = productQuery.toLowerCase();
        return (
            p.name?.toLowerCase().includes(q) ||
            p.master_barcode?.includes(productQuery) ||
            p.barcode?.includes(productQuery)
        );
    });

    // Handle Enter key: if query exactly matches a barcode, auto-select
    const handleProductKeyDown = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            const term = productQuery.trim().toLowerCase();
            const exactMatch = masterProducts.find(p =>
                (p.master_barcode && p.master_barcode.toLowerCase() === term) ||
                (p.barcode && p.barcode.toLowerCase() === term)
            );
            if (exactMatch) {
                setSelectedProduct(exactMatch);
                setProductQuery(exactMatch.name);
                setShowDropdown(false);
            } else if (filteredProducts.length === 1) {
                // Only one result — auto-select it
                setSelectedProduct(filteredProducts[0]);
                setProductQuery(filteredProducts[0].name);
                setShowDropdown(false);
            }
        } else if (e.key === 'Escape') {
            setShowDropdown(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!selectedProduct) {
            showError("Please select a Master Product.");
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
            // Generate unique Stock ID
            const stockId = await generateStockID(selectedProduct.id);

            const batchData = {
                stock_id: stockId,
                mfd: formData.mfd || null,
                exp: formData.exp || null,
                supplier: formData.supplier,
                size: formData.size,
                cost_price: costPrice,
                selling_price: sellingPrice,
                initial_quantity: parseInt(formData.initial_quantity) || 0,
                current_quantity: parseInt(formData.initial_quantity) || 0,
                createdAt: serverTimestamp()
            };

            const batchRef = doc(db, 'products', selectedProduct.id, 'Stock_Batches', stockId);
            await setDocSync(batchRef, batchData);

            success(`Batch added! Stock ID: ${stockId}`);
            onClose();
        } catch (err) {
            console.error("Error saving batch:", err);
            showError("Failed to add stock batch.");
        } finally {
            setLoading(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col md:flex-row max-h-[85vh]">

                {/* Left Side: Info Area */}
                <div className="w-full md:w-1/3 bg-green-50/50 p-6 md:p-8 flex flex-col border-b md:border-b-0 md:border-r border-gray-100 relative items-center justify-center text-center">
                    <button onClick={onClose} className="absolute top-6 left-6 md:hidden text-gray-400 hover:text-gray-900 transition-colors p-2 bg-white rounded-full shadow-sm">
                        <X size={20} />
                    </button>

                    <div className="p-4 bg-green-100 rounded-full text-green-600 shadow-sm mb-6">
                        <ArrowDownToLine size={48} />
                    </div>
                    <h2 className="text-2xl font-bold text-gray-800">
                        Receive Stock Batch
                    </h2>
                    <p className="text-sm text-gray-500 mt-4 leading-relaxed px-4">
                        Add newly received items to an existing Master Product. Each batch gets a unique Stock ID to track the supplier, cost, and expiry dates accurately!
                    </p>
                </div>

                {/* Right Side: Form Area */}
                <div className="w-full md:w-2/3 flex flex-col bg-[#FDFDFD]">
                    <div className="p-6 md:p-8 border-b border-gray-50 flex justify-between items-center hidden md:flex backdrop-blur-md bg-white/50 sticky top-0 z-10">
                        <h3 className="text-lg font-semibold text-gray-800">Batch Details</h3>
                        <button onClick={onClose} className="text-gray-400 hover:text-gray-900 transition-colors p-2 bg-gray-50 hover:bg-gray-100 rounded-full">
                            <X size={20} />
                        </button>
                    </div>

                    <div className="p-6 md:p-8 overflow-y-auto flex-1">
                        <form id="stockForm" onSubmit={handleSubmit} className="space-y-6">

                            <div className="space-y-6">
                                {/* Master Product Search & Select */}
                                <div className="space-y-1">
                                    <label className="text-xs font-semibold text-gray-600">
                                        Select Master Product *
                                    </label>

                                    {selectedProduct ? (
                                        /* Selected state */
                                        <div className="flex items-center gap-3 h-12 px-4 bg-green-50 border border-green-300 rounded-xl">
                                            <CheckCircle2 size={18} className="text-green-600 shrink-0" />
                                            <div className="flex-1 min-w-0">
                                                <p className="font-semibold text-green-800 text-sm truncate">{selectedProduct.name}</p>
                                                {selectedProduct.master_barcode && (
                                                    <p className="text-[10px] font-mono text-green-600">{selectedProduct.master_barcode}</p>
                                                )}
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => { setSelectedProduct(null); setProductQuery(''); setTimeout(() => searchRef.current?.focus(), 50); }}
                                                className="text-green-500 hover:text-red-500 transition-colors p-1 rounded"
                                                title="Change product"
                                            >
                                                <X size={16} />
                                            </button>
                                        </div>
                                    ) : (
                                        /* Search state */
                                        <div className="relative">
                                            <PackageSearch size={18} className="absolute left-3 top-3.5 text-gray-400 pointer-events-none" />
                                            <input
                                                ref={searchRef}
                                                type="text"
                                                value={productQuery}
                                                onChange={e => { setProductQuery(e.target.value); setShowDropdown(true); }}
                                                onKeyDown={handleProductKeyDown}
                                                onFocus={() => setShowDropdown(true)}
                                                onBlur={() => setTimeout(() => setShowDropdown(false), 150)}
                                                placeholder="Search by name or scan master barcode + Enter…"
                                                className="w-full h-12 pl-10 pr-4 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-100 focus:border-green-500 transition-all text-sm text-gray-800 placeholder:text-gray-400"
                                                autoFocus
                                            />
                                            {showDropdown && filteredProducts.length > 0 && (
                                                <ul className="absolute z-50 left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-xl max-h-48 overflow-y-auto text-sm">
                                                    {filteredProducts.map(p => (
                                                        <li
                                                            key={p.id}
                                                            onMouseDown={() => {
                                                                setSelectedProduct(p);
                                                                setProductQuery(p.name);
                                                                setShowDropdown(false);
                                                            }}
                                                            className="flex items-center justify-between px-4 py-2.5 hover:bg-green-50 cursor-pointer transition-colors group"
                                                        >
                                                            <span className="font-medium text-gray-800 group-hover:text-green-800">{p.name}</span>
                                                            {p.master_barcode && (
                                                                <span className="text-[10px] font-mono text-gray-400 group-hover:text-green-600 ml-2">{p.master_barcode}</span>
                                                            )}
                                                        </li>
                                                    ))}
                                                </ul>
                                            )}
                                            {showDropdown && productQuery.length > 0 && filteredProducts.length === 0 && (
                                                <div className="absolute z-50 left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-lg px-4 py-3 text-sm text-gray-400 italic">
                                                    No products found
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>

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
                                            className="w-full h-12 px-10 py-2 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-100 focus:border-green-500 transition-all text-gray-800 text-sm appearance-none"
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
                                            className="w-full h-12 px-10 py-2 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-100 focus:border-green-500 transition-all text-gray-800 text-sm appearance-none"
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

                                    {/* Initial Quantity */}
                                    <div className="space-y-1 relative md:col-span-2">
                                        <Input
                                            id="initial_quantity"
                                            type="number"
                                            label="Received Quantity"
                                            value={formData.initial_quantity}
                                            onChange={handleChange}
                                            required
                                            min="1"
                                            className="h-12 border-gray-200 bg-green-50/30"
                                            icon={ArchiveRestore}
                                        />
                                    </div>
                                </div>
                            </div>
                        </form>
                    </div>

                    <div className="p-6 border-t border-gray-100 flex justify-end gap-3 bg-gray-50/50 mt-auto">
                        <Button type="button" variant="secondary" onClick={onClose} disabled={loading} className="px-6 h-11 border border-gray-200 hover:bg-white shadow-sm">
                            Cancel
                        </Button>
                        <Button type="submit" form="stockForm" isLoading={loading} className="px-8 h-11 bg-green-600 hover:bg-green-700 shadow-md shadow-green-200">
                            <Save size={18} className="mr-2" />
                            Receive Goods
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AddStockModal;
