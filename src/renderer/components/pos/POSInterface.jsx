import { addDocSync } from "../../../db/syncWrapper";
import React, { useState, useEffect } from 'react';
import { collection, onSnapshot, query, orderBy, doc, addDoc, serverTimestamp, collectionGroup, where } from 'firebase/firestore';
import { db } from '../../../db/firebase';
import { Search, ShoppingCart, Trash2, Plus, Minus, Banknote, X, Clock, FileText, PauseCircle, Coffee, Utensils, Package, Apple, Sandwich, Store } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { useSettings } from '../../context/SettingsContext';
import Button from '../ui/Button';
import CheckoutModal from './CheckoutModal';
import HeldOrdersModal from './HeldOrdersModal';
import OrderHistoryModal from './OrderHistoryModal';
import ProductDiscountModal from './ProductDiscountModal';

const POSInterface = ({ orderType, isHistoryOpen, setIsHistoryOpen, isHeldOrdersOpen, setIsHeldOrdersOpen, searchTerm, setSearchTerm, scanTrigger, onScanComplete }) => {
    const { success, error, warning } = useToast();
    const { currencySymbol, stores, activeStoreId, setActiveStoreId } = useSettings();
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [cart, setCart] = useState([]);
    const [selectedCategory, setSelectedCategory] = useState('All');
    const [activeBatches, setActiveBatches] = useState([]);
    const [sizePickerTarget, setSizePickerTarget] = useState(null); // { product, optionGroups }
    // Mobile cart drawer state
    const [isCartDrawerOpen, setIsCartDrawerOpen] = useState(false);
    // Mobile-only search state
    const [mobileSearch, setMobileSearch] = useState('');

    // Compute products with their active batches and correct aggregate stock/price
    const posProducts = React.useMemo(() => {
        return products.map(p => {
            const pBatches = activeBatches.filter(b => b.productId === p.id).sort((a, b) => {
                const dateA = a.exp || '9999-12-31';
                const dateB = b.exp || '9999-12-31';
                return dateA.localeCompare(dateB);
            });
            const totalStock = pBatches.reduce((sum, b) => sum + b.current_quantity, 0);
            const price = pBatches.length > 0 ? pBatches[0].selling_price : 0;
            return {
                ...p,
                stock: totalStock,
                price: price, // Oldest batch price
                batches: pBatches
            };
        });
    }, [products, activeBatches]);

    // Barcode Scanning Logic
    useEffect(() => {
        if (scanTrigger > 0 && searchTerm) {
            const term = searchTerm.trim().toLowerCase();

            // 1. Exact stock_id match → specific batch
            const specificBatch = activeBatches.find(b => b.stock_id.toLowerCase() === term);
            if (specificBatch) {
                const matchedProduct = posProducts.find(p => p.id === specificBatch.productId);
                if (matchedProduct) {
                    addToCart(matchedProduct, specificBatch);
                    if (onScanComplete) onScanComplete();
                    return;
                }
            }

            // 2. Master barcode match → may trigger size picker
            const matchedMaster = posProducts.find(p =>
                (p.master_barcode && p.master_barcode.toLowerCase() === term) ||
                (p.barcode && p.barcode.toLowerCase() === term)
            );
            if (matchedMaster) {
                addToCart(matchedMaster, null);
                if (onScanComplete) onScanComplete();
                return;
            }

            error(`Product or Batch not found for: ${searchTerm}`);
            if (onScanComplete) onScanComplete();
        }
    }, [scanTrigger]);

    // Checkout State
    const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
    const [showReferenceModal, setShowReferenceModal] = useState(false);
    const [referenceId, setReferenceId] = useState('');

    const handleCheckoutClick = () => {
        if (orderType === 'uber-eats' || orderType === 'pickme') {
            setShowReferenceModal(true);
        } else {
            setIsCheckoutOpen(true);
        }
    };

    // Edit Order Logic
    const [editingOrderId, setEditingOrderId] = useState(null);
    const [customOrderId, setCustomOrderId] = useState('');

    // Product Discount Logic
    const [selectedItemForDiscount, setSelectedItemForDiscount] = useState(null);

    const handleApplyProductDiscount = (updatedItem) => {
        setCart(prev => prev.map(i => i.id === updatedItem.id ? updatedItem : i));
        setSelectedItemForDiscount(null);
    };

    const calculateItemTotal = (item) => {
        let price = item.price;
        if (item.customPrice !== undefined && item.customPrice !== null) {
            price = item.customPrice;
        }
        let itemTotal = price * item.qty;
        if (item.discountAmount) {
            itemTotal -= (item.discountAmount * item.qty);
        }
        return Math.max(0, itemTotal);
    };

    const handleOrderComplete = () => {
        setCart([]);
        setDiscount(0);
        setEditingOrderId(null);
        setCustomOrderId('');
        setSelectedItemForDiscount(null);
        setReferenceId('');
    };

    const handleEditOrder = (order) => {
        if (!order || !order.items || !Array.isArray(order.items)) {
            error("Invalid order data for editing.");
            return;
        }

        if (cart.length > 0) {
            if (!window.confirm("Current cart will be cleared. Continue?")) return;
        }

        // Deep copy + Attach current stock info from products state
        const itemsWithStock = order.items.map(item => {
            const currentProduct = products.find(p => p.id === item.id);
            return {
                ...item,
                stock: currentProduct ? currentProduct.stock : 0 // Sync with real-time stock
            };
        });

        setCart(itemsWithStock);
        setDiscount(order.discount || 0);
        setEditingOrderId(order.id);
        setCustomOrderId(order.id);
        setIsHistoryOpen(false);
        success(`Editing Order #${order.id}`);
    };

    const handleCancelEdit = () => {
        if (window.confirm("Cancel editing? Unsaved changes will be lost.")) {
            setEditingOrderId(null);
            setCustomOrderId('');
            setCart([]);
            setDiscount(0);
            setDiscountType('amount');
        }
    };

    // Hold Order Logic
    const handleHoldOrder = async () => {
        if (cart.length === 0) return;

        try {
            const subtotal = cart.reduce((sum, item) => sum + (item.price * item.qty), 0);
            await addDocSync(collection(db, "held_orders"), {
                items: cart,
                subtotal: subtotal,
                total: subtotal,
                heldAt: serverTimestamp(),
                note: ''
            });

            setCart([]);
            success("Order held successfully");
        } catch (err) {
            console.error("Error holding order:", err);
            error("Failed to hold order");
        }
    };

    const handleRestoreOrder = (items) => {
        setCart(items);
    };

    // Fetch Products Real-time
    useEffect(() => {
        const q = query(collection(db, "products"), orderBy("createdAt", "desc"));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const productsData = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            setProducts(productsData);
            setLoading(false);
        }, (err) => {
            console.error("Error fetching products:", err);
            setLoading(false);
        });

        // Also fetch all active stock batches (Filter on client to avoid requiring a composite index)
        const batchesQuery = query(collectionGroup(db, 'Stock_Batches'));
        const unsubscribeBatches = onSnapshot(batchesQuery, (snapshot) => {
            const b = snapshot.docs.map(doc => ({
                id: doc.id,
                productId: doc.ref.parent.parent.id, // products/{productId}/Stock_Batches/{batchId}
                ...doc.data()
            })).filter(batch => batch.current_quantity > 0);
            setActiveBatches(b);
        }, (err) => {
            console.error("Error fetching batches:", err);
        });

        return () => {
            unsubscribe();
            unsubscribeBatches();
        };
    }, []);

    // --- ID Logic ---
    const [nextOrderId, setNextOrderId] = useState('Loading...');

    useEffect(() => {
        const date = new Date();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const year = date.getFullYear();
        const monthYear = `${month}${year}`;
        const docId = `orders_${monthYear}`;

        const unsubscribe = onSnapshot(doc(db, "counters", docId), (docSnap) => {
            if (docSnap.exists()) {
                const count = docSnap.data().count || 0;
                setNextOrderId(`${monthYear}-${count + 1}`);
            } else {
                setNextOrderId(`${monthYear}-1`);
            }
        });

        return () => unsubscribe();
    }, []);

    // --- Cart Actions ---

    // Core function — runs after size is known (or not needed)
    const addToCartResolved = (product, specificBatch = null) => {
        if (product.stock <= 0) {
            error(`"${product.name}" is out of stock!`);
            return;
        }

        setCart(prev => {
            let remainingToAdd = 1;
            const newCart = [...prev];

            if (specificBatch) {
                const cartItemId = `${product.id}_${specificBatch.stock_id}`;
                const existingItemIndex = newCart.findIndex(item => item.cartItemId === cartItemId);
                const currentQtyInCart = existingItemIndex >= 0 ? newCart[existingItemIndex].qty : 0;

                if (currentQtyInCart + 1 > specificBatch.current_quantity) {
                    warning(`Only ${specificBatch.current_quantity} in stock for this batch.`);
                } else {
                    if (existingItemIndex >= 0) {
                        newCart[existingItemIndex] = {
                            ...newCart[existingItemIndex],
                            qty: newCart[existingItemIndex].qty + 1
                        };
                    } else {
                        newCart.push({
                            ...product,
                            cartItemId,
                            batch_id: specificBatch.stock_id,
                            size: specificBatch.size || 'N/A',
                            price: specificBatch.selling_price,
                            cost: specificBatch.cost_price,
                            qty: 1,
                            stock: specificBatch.current_quantity
                        });
                    }
                }
                return newCart;
            }

            // FIFO over all batches (already sorted by exp)
            const availableBatches = product.batches || [];
            for (const batch of availableBatches) {
                if (remainingToAdd <= 0) break;
                const cartItemId = `${product.id}_${batch.stock_id}`;
                const existingItemIndex = newCart.findIndex(item => item.cartItemId === cartItemId);
                const currentQtyInCart = existingItemIndex >= 0 ? newCart[existingItemIndex].qty : 0;
                const availableInBatch = batch.current_quantity - currentQtyInCart;

                if (availableInBatch > 0) {
                    const qtyToTake = Math.min(availableInBatch, remainingToAdd);
                    if (existingItemIndex >= 0) {
                        newCart[existingItemIndex] = {
                            ...newCart[existingItemIndex],
                            qty: newCart[existingItemIndex].qty + qtyToTake
                        };
                    } else {
                        newCart.push({
                            ...product,
                            cartItemId,
                            batch_id: batch.stock_id,
                            size: batch.size || 'N/A',
                            price: batch.selling_price,
                            cost: batch.cost_price,
                            qty: qtyToTake,
                            stock: batch.current_quantity
                        });
                    }
                    remainingToAdd -= qtyToTake;
                }
            }
            if (remainingToAdd > 0) warning(`Could only add some items. Check stock.`);
            return newCart;
        });
    };

    // Public addToCart — checks for size ambiguity first
    const addToCart = (product, specificBatch = null) => {
        if (specificBatch) {
            // Specific batch selected — no ambiguity
            addToCartResolved(product, specificBatch);
            return;
        }

        // Find active batches for this product
        const activeBatchesForProduct = (product.batches || []).filter(b => (b.current_quantity || 0) > 0);
        const distinctSizes = [...new Set(activeBatchesForProduct.map(b => b.size || 'N/A').filter(Boolean))];
        const distinctPrices = [...new Set(activeBatchesForProduct.map(b => Number(b.selling_price || 0).toFixed(2)))];

        // Show picker when there are multiple size options OR multiple active selling prices.
        // If only one active price exists, no price picker is needed.
        if (distinctSizes.length > 1 || distinctPrices.length > 1) {
            const optionMap = new Map();

            activeBatchesForProduct.forEach((b) => {
                const size = b.size || 'N/A';
                const price = Number(b.selling_price || 0);
                const key = `${size}__${price.toFixed(2)}`;

                if (!optionMap.has(key)) {
                    optionMap.set(key, { key, size, price, batches: [], stock: 0 });
                }

                const group = optionMap.get(key);
                group.batches.push(b);
                group.stock += Number(b.current_quantity || 0);
            });

            const optionGroups = Array.from(optionMap.values()).sort((a, b) => {
                // Show lower price first, then size name
                if (a.price !== b.price) return a.price - b.price;
                return a.size.localeCompare(b.size);
            });

            setSizePickerTarget({ product, optionGroups });
            return;
        }

        // Single size or no size — go straight to FIFO
        addToCartResolved(product, null);
    };

    // --- Size Picker Keyboard Shortcuts ---
    useEffect(() => {
        if (!sizePickerTarget) return;

        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                setSizePickerTarget(null);
                return;
            }

            const key = parseInt(e.key);
            if (!isNaN(key) && key >= 1 && key <= 9) {
                const index = key - 1;
                if (index < sizePickerTarget.optionGroups.length) {
                    e.preventDefault();
                    e.stopPropagation();
                    const selectedOption = sizePickerTarget.optionGroups[index];
                    const optionBatches = [...selectedOption.batches].sort((a, b) => (a.exp || '9999').localeCompare(b.exp || '9999'));

                    const filteredProduct = {
                        ...sizePickerTarget.product,
                        batches: optionBatches,
                        stock: selectedOption.stock,
                        price: selectedOption.price
                    };
                    setSizePickerTarget(null);
                    setSearchTerm(''); // Clear the search bar
                    addToCartResolved(filteredProduct, null);
                    if (onScanComplete) onScanComplete();
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [sizePickerTarget, addToCartResolved, onScanComplete]);

    const updateQty = (cartItemId, delta) => {
        setCart(prev => {
            return prev.map(item => {
                if (item.cartItemId === cartItemId) {
                    const newQty = item.qty + delta;
                    if (newQty <= 0) return null;

                    if (newQty > item.stock) {
                        warning(`Max batch stock reached for ${item.name}`);
                        return item;
                    }
                    return { ...item, qty: newQty };
                }
                return item;
            }).filter(Boolean);
        });
    };

    const clearCart = () => {
        if (window.confirm("Clear current cart?")) {
            setCart([]);
        }
    };

    // --- Calculations ---
    const [discount, setDiscount] = useState(0);
    const [discountType, setDiscountType] = useState('amount'); // 'amount' or 'percent'

    const format = (val) => Number.isInteger(Number(val)) ? val : Number(val).toFixed(2);

    let originalSubtotal = 0;
    let totalItemDiscount = 0;

    cart.forEach(item => {
        let originalPrice = Number(item.price);
        let effectivePrice = item.customPrice !== undefined ? Number(item.customPrice) : Number(item.price);
        if (item.discountAmount) effectivePrice -= Number(item.discountAmount);

        originalSubtotal += (originalPrice * item.qty);
        totalItemDiscount += ((originalPrice - effectivePrice) * item.qty);
    });

    const subtotal = originalSubtotal - totalItemDiscount;

    // Evaluate actual discount amount
    const actualDiscountAmount = discountType === 'percent'
        ? (subtotal * (discount / 100))
        : discount;

    const total = Math.max(0, subtotal - actualDiscountAmount);

    // --- Categories ---
    const [categories, setCategories] = useState(['All']);

    useEffect(() => {
        const q = query(collection(db, "categories"), orderBy("createdAt", "desc"));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const cats = snapshot.docs.map(doc => doc.data().name);
            setCategories(['All', ...cats]);
        }, (err) => {
            console.error("Error fetching categories:", err);
        });
        return () => unsubscribe();
    }, []);

    const mobileSearchTerm = mobileSearch || searchTerm;

    const filteredProducts = posProducts.filter(product => {
        const matchesSearch = product.name.toLowerCase().includes(mobileSearchTerm.toLowerCase()) ||
            (product.master_barcode && product.master_barcode.includes(mobileSearchTerm)) ||
            (product.barcode && product.barcode.includes(mobileSearchTerm));
        const matchesCategory = selectedCategory === 'All' || product.category === selectedCategory;
        return matchesSearch && matchesCategory;
    });

    const cartItemCount = cart.reduce((sum, item) => sum + item.qty, 0);

    return (
        <div className="flex h-full gap-6 relative">
            {/* Left: Product Grid */}
            <div className="flex-1 flex flex-col gap-4 min-w-0 pt-0 overflow-hidden">
                {/* Mobile-only Search Bar */}
                <div className="md:hidden relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                    <input
                        type="text"
                        placeholder="Search products..."
                        value={mobileSearch}
                        onChange={(e) => setMobileSearch(e.target.value)}
                        className="w-full pl-9 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-purple-200 focus:border-purple-500 shadow-sm"
                    />
                </div>
                {/* Category Bar */}
                <div className="bg-white p-2 border border-gray-100 rounded-none shadow-sm w-full overflow-hidden shrink-0 flex items-center gap-2">
                    <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar items-center flex-1">
                        {categories.map(cat => {
                            let Icon = Package;
                            const lowerCat = cat.toLowerCase();
                            if (lowerCat === 'all') Icon = ShoppingCart;
                            else if (lowerCat.includes('coffee') || lowerCat.includes('tea')) Icon = Coffee;
                            else if (lowerCat.includes('food') || lowerCat.includes('meal')) Icon = Utensils;
                            else if (lowerCat.includes('fruit') || lowerCat.includes('veg')) Icon = Apple;
                            else if (lowerCat.includes('snack') || lowerCat.includes('bread')) Icon = Sandwich;

                            return (
                                <button
                                    key={cat}
                                    onClick={() => setSelectedCategory(cat)}
                                    className={`
                                        flex items-center gap-1.5 px-3 py-1.5 shadow-sm transition-all duration-200
                                        border rounded-none shrink-0
                                        ${selectedCategory === cat
                                            ? 'bg-purple-600 text-white border-purple-600'
                                            : 'bg-white text-gray-600 border-gray-200 hover:border-purple-300 hover:bg-gray-50'
                                        }
                                    `}
                                >
                                    <Icon size={14} />
                                    <span className="text-xs font-bold whitespace-nowrap">{cat}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Grid */}
                <div className="flex-1 overflow-y-auto pr-1 md:pr-2">
                    {loading ? (
                        <div className="flex justify-center items-center h-full">
                            <div className="animate-spin h-8 w-8 border-4 border-purple-500 rounded-full border-t-transparent"></div>
                        </div>
                    ) : (
                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 md:gap-4">
                            {filteredProducts.map(product => (
                                <button
                                    key={product.id}
                                    onClick={() => addToCart(product, null)}
                                    className={`bg-white p-3 md:p-4 border border-gray-200 hover:border-purple-400 hover:bg-gray-50 transition-colors text-left flex flex-col h-[150px] md:h-[180px]
                                        ${product.stock <= 0 ? 'opacity-60 grayscale cursor-not-allowed' : 'cursor-pointer'}
                                    `}
                                    style={{ borderRadius: '0px' }}
                                    disabled={product.stock <= 0}
                                >
                                    <div className="flex-1">
                                        <div className="flex justify-between items-start">
                                            <h3 className="font-semibold text-gray-800 text-xs md:text-sm line-clamp-2 leading-tight mb-1 pr-1">{product.name}</h3>
                                            {product.size && product.size !== 'N/A' && (
                                                <span className="shrink-0 px-1.5 py-0.5 bg-gray-100 border border-gray-200 rounded-none text-[10px] font-bold text-gray-600 uppercase">
                                                    {product.size}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-xs text-gray-500 mb-2">{product.category}</p>
                                    </div>
                                    <div className="mt-auto">
                                        <div className="flex justify-between items-end">
                                            <span className="text-base md:text-lg font-bold text-purple-600">{currencySymbol}{Number(product.price).toFixed(2)}</span>
                                            <span className={`text-xs px-1.5 py-0.5 rounded-none font-medium ${product.stock <= 0 ? 'bg-red-100 text-red-600' : 'bg-gray-100 text-gray-600'}`}>
                                                {product.stock} left
                                            </span>
                                        </div>
                                    </div>
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Right: Cart Panel — hidden on mobile, shown on desktop */}
            <div className="hidden md:flex w-[480px] flex-col bg-white rounded-none shadow-lg border border-gray-200 overflow-hidden" style={{ borderRadius: '0px' }}>
                <div className="px-4 pt-4 pb-3 bg-gray-50 border-b border-gray-200 flex justify-between items-start gap-2">

                    {/* Left: Order ID + Store stacked */}
                    <div className="flex flex-col gap-1 min-w-0">
                        <div className="flex items-center gap-2 text-gray-800 font-bold flex-wrap">
                            <div className="flex items-center gap-2">
                                <ShoppingCart size={20} className="text-purple-600 shrink-0" />
                                <span className="text-base">{editingOrderId ? 'Editing:' : 'Order:'}</span>
                                {editingOrderId ? (
                                    <input
                                        type="text"
                                        value={customOrderId}
                                        onChange={(e) => setCustomOrderId(e.target.value)}
                                        className="w-28 bg-transparent border-b border-gray-300 focus:border-purple-600 focus:outline-none text-blue-600 font-mono text-base font-bold px-1 rounded-none"
                                        placeholder="Order ID"
                                    />
                                ) : (
                                    <span className="font-mono text-base font-bold text-gray-600">#{nextOrderId}</span>
                                )}
                                {cart.length > 0 && (
                                    <div className="px-2 py-0.5 bg-gray-100 text-gray-500 rounded-none flex items-center gap-1.5 text-xs font-semibold border border-gray-200">
                                        <span>{cart.reduce((sum, item) => sum + item.qty, 0)} qty</span>
                                    </div>
                                )}
                            </div>

                            {/* Store selector — icon and text mapping (More compact) */}
                            {stores && stores.length > 0 && (
                                <div className="flex items-center gap-1.5 ml-auto pl-4 border-l border-gray-200">
                                    {stores.map(store => (
                                        <button
                                            key={store.id}
                                            onClick={() => setActiveStoreId(store.id)}
                                            title={store.name}
                                            className={`relative px-2 py-1 rounded-lg transition-all flex items-center justify-center border group gap-1
                                                ${activeStoreId === store.id
                                                    ? 'bg-orange-500 border-orange-500 text-white shadow-sm transform scale-102'
                                                    : 'bg-white border-gray-100 text-gray-500 hover:border-orange-300 hover:text-orange-500 hover:bg-orange-50'
                                                }`}
                                        >
                                            <Store size={12} />
                                            <span className={`text-[10px] font-bold tracking-tight uppercase ${activeStoreId === store.id ? 'text-white' : 'text-gray-500 group-hover:text-orange-600'}`}>
                                                {store.name}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Right: Action buttons */}
                    <div className="flex items-center gap-2 shrink-0">
                        {editingOrderId && (
                            <button
                                onClick={handleCancelEdit}
                                className="text-xs font-bold text-white bg-red-500 hover:bg-red-600 px-3 py-1.5 rounded-none transition-colors shadow-sm uppercase tracking-wider"
                            >
                                Cancel Edit
                            </button>
                        )}
                        {cart.length > 0 && (
                            <button
                                onClick={clearCart}
                                className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-none transition-colors"
                                title="Clear Cart"
                            >
                                <Trash2 size={18} />
                            </button>
                        )}
                    </div>
                </div>

                {/* Cart Items */}
                <div className="flex-1 overflow-y-auto p-4 space-y-2">
                    {cart.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-gray-400 opacity-60">
                            <ShoppingCart size={48} className="mb-2" />
                            <p>Cart is empty</p>
                        </div>
                    ) : (
                        cart.map(item => (
                            <div
                                key={item.cartItemId}
                                onClick={() => setSelectedItemForDiscount(item)}
                                className="flex items-center bg-white border border-gray-100 p-2 rounded-none shadow-sm cursor-pointer hover:bg-gray-50 transition-colors"
                            >
                                {/* Left: Decrement/Trash & Qty */}
                                <div className="flex items-center gap-1 bg-gray-50 rounded-none p-0.5 border border-gray-200 shrink-0" onClick={(e) => e.stopPropagation()}>
                                    <button onClick={() => updateQty(item.cartItemId, -1)} className="w-8 h-8 flex items-center justify-center text-gray-600 hover:bg-white hover:text-red-500 hover:shadow-sm rounded-none transition-colors">
                                        {item.qty === 1 ? <Trash2 size={16} className="text-red-500" /> : <Minus size={16} />}
                                    </button>
                                    <span className="w-6 text-center text-sm font-semibold">{item.qty}</span>
                                </div>

                                {/* Middle: Details */}
                                <div className="flex-1 min-w-0 flex items-center justify-between px-3">
                                    <div className="flex flex-col gap-0.5 truncate">
                                        <span className="font-semibold text-gray-800 truncate text-sm">{item.name}</span>
                                        <div className="flex items-center gap-1 flex-wrap">
                                            {item.size && item.size !== 'N/A' && (
                                                <span className="text-[10px] text-gray-500 font-bold uppercase bg-gray-100 px-1.5 py-0.5 rounded-none border border-gray-200 shrink-0">
                                                    {item.size}
                                                </span>
                                            )}
                                            {item.batch_id && (
                                                <span className="text-[9px] text-purple-600 font-bold bg-purple-50 px-1.5 py-0.5 rounded-none border border-purple-100 shrink-0 font-mono">
                                                    {item.batch_id}
                                                </span>
                                            )}
                                            {((item.discountAmount > 0) || (item.customPrice !== undefined)) && (
                                                <span className="text-[10px] text-orange-600 font-bold bg-orange-50 px-1.5 py-0.5 rounded-none border border-orange-200 shrink-0">
                                                    Adj.
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    <div className="text-sm font-bold text-gray-900 shrink-0 ml-2">
                                        {currencySymbol}{calculateItemTotal(item).toFixed(2)}
                                    </div>
                                </div>

                                {/* Right: Increment */}
                                <div className="flex items-center bg-gray-50 rounded-none p-0.5 border border-gray-200 shrink-0" onClick={(e) => e.stopPropagation()}>
                                    <button onClick={() => updateQty(item.cartItemId, 1)} className="w-8 h-8 flex items-center justify-center text-gray-600 hover:bg-white hover:text-blue-500 hover:shadow-sm rounded-none transition-colors">
                                        <Plus size={16} />
                                    </button>
                                </div>
                            </div>
                        ))
                    )}
                </div>

                {/* Footer */}
                <div className="p-5 bg-gray-50 border-t border-gray-200 space-y-4">
                    <div className="space-y-2">
                        <div className="flex justify-between text-gray-600 text-sm">
                            <span className="font-medium">{totalItemDiscount > 0 ? `Subtotal (${currencySymbol}${format(originalSubtotal)} - ${currencySymbol}${format(totalItemDiscount)})` : 'Subtotal'}</span>
                            <span>{currencySymbol}{subtotal.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between items-center text-gray-600">
                            <span className="text-sm font-medium">{totalItemDiscount > 0 && actualDiscountAmount > 0 ? `Total Discount (${currencySymbol}${format(totalItemDiscount)} + ${currencySymbol}${format(actualDiscountAmount)})` : 'Discount'}</span>
                            <div className="flex items-center gap-2">
                                <div className="flex border border-gray-200 rounded-md overflow-hidden bg-white">
                                    <button
                                        onClick={() => { setDiscountType('amount'); setDiscount(0); }}
                                        className={`px-2 py-1 text-xs font-bold transition-colors ${discountType === 'amount' ? 'bg-purple-100 text-purple-700' : 'text-gray-500 hover:bg-gray-100'}`}
                                    >
                                        {currencySymbol}
                                    </button>
                                    <button
                                        onClick={() => { setDiscountType('percent'); setDiscount(0); }}
                                        className={`px-2 py-1 text-xs font-bold transition-colors border-l border-gray-200 ${discountType === 'percent' ? 'bg-purple-100 text-purple-700' : 'text-gray-500 hover:bg-gray-100'}`}
                                    >
                                        %
                                    </button>
                                </div>
                                <span className="text-gray-400">-</span>
                                <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={discount || ''}
                                    onChange={(e) => setDiscount(Math.max(0, parseFloat(e.target.value) || 0))}
                                    className="w-20 text-right px-2 py-1 text-sm border border-gray-200 rounded-md focus:outline-none focus:border-purple-500 bg-white"
                                    placeholder={discountType === 'amount' ? "0.00" : "0"}
                                />
                            </div>
                        </div>
                        <div className="flex justify-between text-2xl font-bold text-gray-900 pt-2 border-t border-gray-200">
                            <span>Total</span>
                            <span>{currencySymbol}{total.toFixed(2)}</span>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <Button variant="secondary" className="h-14" disabled={cart.length === 0} onClick={handleHoldOrder}>
                            <PauseCircle size={20} className="mr-2 text-orange-500" /> Hold
                        </Button>
                        <Button className="h-14 text-lg bg-green-600 hover:bg-green-700" disabled={cart.length === 0} onClick={handleCheckoutClick}>
                            <Banknote size={20} className="mr-2" /> Pay Cash
                        </Button>
                    </div>
                </div>
            </div>

            {/* ============================================
                MOBILE ONLY: Cart FAB & Slide-up Drawer
            ============================================ */}
            {/* FAB: floating cart button */}
            <button
                onClick={() => setIsCartDrawerOpen(true)}
                className={`md:hidden fixed bottom-[72px] right-4 z-30 flex items-center gap-2 text-white pl-4 pr-5 py-3.5 rounded-full shadow-2xl transition-all active:scale-95
                    ${cartItemCount > 0
                        ? 'bg-gradient-to-r from-green-500 to-green-600 shadow-green-900/30'
                        : 'bg-gray-500 shadow-gray-900/20'
                    }
                `}
            >
                <ShoppingCart size={20} />
                {/* Pulse ring when cart has items */}
                {cartItemCount > 0 && (
                    <>
                        <span className="absolute inset-0 rounded-full animate-ping bg-green-400 opacity-20 pointer-events-none" />
                        <span className="absolute -top-1.5 -right-1.5 flex items-center justify-center bg-red-500 text-white text-[10px] font-bold rounded-full w-5 h-5 shadow-sm">
                            {cartItemCount}
                        </span>
                    </>
                )}
                <span className="text-sm font-bold">
                    {cartItemCount === 0 ? 'Cart' : `${cartItemCount} item${cartItemCount > 1 ? 's' : ''}`}
                </span>
                {cartItemCount > 0 && (
                    <span className="text-sm font-bold opacity-90">· {currencySymbol}{total.toFixed(2)}</span>
                )}
            </button>

            {/* Mobile Cart Drawer (full-screen slide-up) */}
            {isCartDrawerOpen && (
                <div className="md:hidden fixed inset-0 z-50 flex flex-col">
                    {/* Backdrop */}
                    <div
                        className="flex-1 bg-black/40 backdrop-blur-sm"
                        onClick={() => setIsCartDrawerOpen(false)}
                    />
                    {/* Drawer */}
                    <div className="bg-white flex flex-col rounded-t-3xl shadow-2xl max-h-[92vh] animate-in slide-in-from-bottom duration-300">
                        {/* Drawer Handle */}
                        <div className="flex justify-center pt-3 pb-1 shrink-0">
                            <div className="w-10 h-1 bg-gray-300 rounded-full" />
                        </div>
                        {/* Drawer Header */}
                        <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between shrink-0">
                            <div className="flex items-center gap-2">
                                <ShoppingCart size={18} className="text-purple-600" />
                                <span className="font-bold text-gray-900">Your Order</span>
                                {cartItemCount > 0 && (
                                    <span className="bg-purple-100 text-purple-700 text-xs font-bold px-2 py-0.5 rounded-full">{cartItemCount} items</span>
                                )}
                            </div>
                            <div className="flex items-center gap-2">
                                {cart.length > 0 && (
                                    <button
                                        onClick={clearCart}
                                        className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-full transition-colors"
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                )}
                                <button
                                    onClick={() => setIsCartDrawerOpen(false)}
                                    className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-full transition-colors"
                                >
                                    <X size={18} />
                                </button>
                            </div>
                        </div>

                        {/* Cart Items */}
                        <div className="flex-1 overflow-y-auto p-4 space-y-2 min-h-0">
                            {cart.length === 0 ? (
                                <div className="h-40 flex flex-col items-center justify-center text-gray-400">
                                    <ShoppingCart size={40} className="mb-2 opacity-40" />
                                    <p className="text-sm">Cart is empty</p>
                                </div>
                            ) : (
                                cart.map(item => (
                                    <div
                                        key={item.cartItemId}
                                        onClick={() => setSelectedItemForDiscount(item)}
                                        className="flex items-center bg-gray-50 border border-gray-100 p-3 rounded-xl cursor-pointer hover:bg-gray-100 transition-colors"
                                    >
                                        {/* Decrement */}
                                        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                                            <button
                                                onClick={() => updateQty(item.cartItemId, -1)}
                                                className="w-11 h-11 flex items-center justify-center bg-white border border-gray-200 rounded-xl text-gray-600 active:bg-red-50 active:text-red-500"
                                            >
                                                {item.qty === 1 ? <Trash2 size={16} className="text-red-500" /> : <Minus size={16} />}
                                            </button>
                                            <span className="w-7 text-center text-sm font-bold">{item.qty}</span>
                                        </div>
                                        {/* Details */}
                                        <div className="flex-1 min-w-0 px-3">
                                            <p className="font-semibold text-gray-800 truncate text-sm">{item.name}</p>
                                            {item.size && item.size !== 'N/A' && (
                                                <span className="text-[10px] text-gray-500 font-bold uppercase bg-gray-200 px-1.5 py-0.5 rounded">{item.size}</span>
                                            )}
                                        </div>
                                        {/* Price + Increment */}
                                        <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                                            <span className="text-sm font-bold text-gray-900">{currencySymbol}{calculateItemTotal(item).toFixed(2)}</span>
                                            <button
                                                onClick={() => updateQty(item.cartItemId, 1)}
                                                className="w-11 h-11 flex items-center justify-center bg-white border border-gray-200 rounded-xl text-gray-600 active:bg-blue-50 active:text-blue-500"
                                            >
                                                <Plus size={16} />
                                            </button>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>

                        {/* Sticky Drawer Footer: Totals + Pay */}
                        <div className="shrink-0 border-t border-gray-100 bg-white px-4 pt-3 pb-6 space-y-3">
                            {/* Discount row */}
                            <div className="flex items-center justify-between">
                                <span className="text-sm text-gray-500 font-medium">Discount</span>
                                <div className="flex items-center gap-2">
                                    <div className="flex border border-gray-200 rounded-lg overflow-hidden">
                                        <button
                                            onClick={() => { setDiscountType('amount'); setDiscount(0); }}
                                            className={`px-2.5 py-1.5 text-xs font-bold transition-colors ${discountType === 'amount' ? 'bg-purple-100 text-purple-700' : 'text-gray-500'}`}
                                        >
                                            {currencySymbol}
                                        </button>
                                        <button
                                            onClick={() => { setDiscountType('percent'); setDiscount(0); }}
                                            className={`px-2.5 py-1.5 text-xs font-bold transition-colors border-l border-gray-200 ${discountType === 'percent' ? 'bg-purple-100 text-purple-700' : 'text-gray-500'}`}
                                        >
                                            %
                                        </button>
                                    </div>
                                    <input
                                        type="number"
                                        min="0"
                                        value={discount || ''}
                                        onChange={(e) => setDiscount(Math.max(0, parseFloat(e.target.value) || 0))}
                                        className="w-20 text-right px-2 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-purple-500"
                                        placeholder="0"
                                    />
                                </div>
                            </div>
                            {/* Total */}
                            <div className="flex justify-between items-center">
                                <span className="text-lg font-bold text-gray-900">Total</span>
                                <span className="text-2xl font-bold text-gray-900">{currencySymbol}{total.toFixed(2)}</span>
                            </div>
                            {/* Action Buttons */}
                            <div className="grid grid-cols-2 gap-3">
                                <Button
                                    variant="secondary"
                                    className="h-14 text-base"
                                    disabled={cart.length === 0}
                                    onClick={() => { handleHoldOrder(); setIsCartDrawerOpen(false); }}
                                >
                                    <PauseCircle size={20} className="mr-2 text-orange-500" /> Hold
                                </Button>
                                <Button
                                    className="h-14 text-base bg-green-600 hover:bg-green-700"
                                    disabled={cart.length === 0}
                                    onClick={() => { setIsCartDrawerOpen(false); handleCheckoutClick(); }}
                                >
                                    <Banknote size={20} className="mr-2" /> Pay
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <CheckoutModal
                isOpen={isCheckoutOpen}
                onClose={() => setIsCheckoutOpen(false)}
                cart={cart}
                total={total}
                discount={actualDiscountAmount}
                orderType={orderType}
                onOrderComplete={handleOrderComplete}
                editingOrderId={editingOrderId}
                customOrderId={customOrderId}
                currencySymbol={currencySymbol}
                referenceId={referenceId}
                activeStoreId={activeStoreId}
            />

            <HeldOrdersModal
                isOpen={isHeldOrdersOpen}
                onClose={() => setIsHeldOrdersOpen(false)}
                onRestore={handleRestoreOrder}
            />

            <OrderHistoryModal
                isOpen={isHistoryOpen}
                onClose={() => setIsHistoryOpen(false)}
                onEditOrder={handleEditOrder}
                currencySymbol={currencySymbol}
            />

            <ProductDiscountModal
                isOpen={!!selectedItemForDiscount}
                onClose={() => setSelectedItemForDiscount(null)}
                item={selectedItemForDiscount}
                onApply={handleApplyProductDiscount}
                currencySymbol={currencySymbol}
            />

            {/* Platform Reference ID Modal */}
            {showReferenceModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl shadow-xl w-[400px] overflow-hidden">
                        <div className="p-5 border-b border-gray-100 bg-gray-50 flex justify-between items-center">
                            <h3 className="text-lg font-bold text-gray-900">Platform Reference ID</h3>
                            <button onClick={() => setShowReferenceModal(false)} className="text-gray-400 hover:text-gray-600">
                                <X size={20} />
                            </button>
                        </div>
                        <div className="p-5 space-y-4">
                            <p className="text-sm text-gray-500">
                                Enter the order ID from {orderType === 'uber-eats' ? 'Uber Eats' : 'PickMe'} for tracking purposes.
                            </p>
                            <input
                                autoFocus
                                type="text"
                                placeholder="e.g. UBER-555"
                                value={referenceId}
                                onChange={(e) => setReferenceId(e.target.value)}
                                className="w-full border border-gray-200 rounded-lg p-3 outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500"
                            />
                            <div className="flex justify-end gap-3 pt-2">
                                <Button
                                    variant="secondary"
                                    onClick={() => { setShowReferenceModal(false); setReferenceId(''); setIsCheckoutOpen(true); }}
                                >
                                    Skip
                                </Button>
                                <Button
                                    onClick={() => { setShowReferenceModal(false); setIsCheckoutOpen(true); }}
                                    disabled={!referenceId.trim()}
                                    className="bg-purple-600 text-white hover:bg-purple-700 w-24 flex justify-center"
                                >
                                    Continue
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {sizePickerTarget && (
                <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-150">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden">
                        <div className="p-5 border-b border-gray-100 flex justify-between items-center">
                            <div>
                                <h3 className="font-bold text-gray-900 text-base">Select Variant</h3>
                                <p className="text-xs text-gray-500 mt-0.5">{sizePickerTarget.product.name}</p>
                            </div>
                            <button onClick={() => setSizePickerTarget(null)} className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-full transition-colors">
                                <X size={18} />
                            </button>
                        </div>
                        <div className="p-4 space-y-2">
                            {sizePickerTarget.optionGroups.map((option, index) => {
                                return (
                                    <button
                                        key={option.key}
                                        onClick={() => {
                                            const filteredProduct = {
                                                ...sizePickerTarget.product,
                                                batches: [...option.batches].sort((a, b) => (a.exp || '9999').localeCompare(b.exp || '9999')),
                                                stock: option.stock,
                                                price: option.price
                                            };
                                            setSizePickerTarget(null);
                                            addToCartResolved(filteredProduct, null);
                                            if (onScanComplete) onScanComplete();
                                        }}
                                        className="w-full flex items-center justify-between px-4 py-3.5 bg-gray-50 hover:bg-purple-50 hover:border-purple-300 border border-gray-200 rounded-xl transition-all group"
                                    >
                                        <div className="flex items-center gap-3">
                                            {index < 9 && (
                                                <span className="flex-shrink-0 flex items-center justify-center w-6 h-6 rounded bg-gray-200 text-gray-500 font-mono text-xs font-bold group-hover:bg-purple-200 group-hover:text-purple-700 transition-colors">
                                                    {index + 1}
                                                </span>
                                            )}
                                            <span className="text-sm font-bold text-gray-800 group-hover:text-purple-800">
                                                {option.size !== 'N/A' ? option.size : 'Default'} - {currencySymbol}{Number(option.price).toFixed(2)}
                                            </span>
                                        </div>
                                        <div className="text-right">
                                            <div className="text-sm font-bold text-purple-600">{currencySymbol}{Number(option.price).toFixed(2)}</div>
                                            <div className="text-xs text-gray-400">{option.stock} in stock</div>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                        <div className="px-4 pb-4">
                            <button
                                onClick={() => {
                                    setSizePickerTarget(null);
                                    addToCartResolved(sizePickerTarget.product, null);
                                    if (onScanComplete) onScanComplete();
                                }}
                                className="w-full text-xs text-gray-400 hover:text-gray-600 py-2 text-center"
                            >
                                Skip size selection (auto FIFO)
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default POSInterface;
