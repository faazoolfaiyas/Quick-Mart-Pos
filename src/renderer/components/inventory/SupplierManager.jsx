import React, { useState, useEffect } from 'react';
import { collection, doc, onSnapshot, query, orderBy, serverTimestamp } from 'firebase/firestore';
import { addDocSync, updateDocSync, deleteDocSync } from '../../../db/syncWrapper';
import { db } from '../../../db/firebase';
import { X, Plus, Trash2, Truck, Phone, MapPin, MessageCircle, Edit2, Save } from 'lucide-react';
import Button from '../ui/Button';
import Input from '../ui/Input';
import { useToast } from '../../context/ToastContext';

const SupplierManager = ({ isOpen, onClose }) => {
    const { success, error } = useToast();
    const [suppliers, setSuppliers] = useState([]);
    const [formData, setFormData] = useState({
        name: '',
        mobile: '',
        location: ''
    });
    const [loading, setLoading] = useState(false);
    const [editingSupplier, setEditingSupplier] = useState(null);

    useEffect(() => {
        if (!isOpen) return;

        const q = query(collection(db, "suppliers"), orderBy("createdAt", "desc"));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const data = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            setSuppliers(data);
        });

        return () => unsubscribe();
    }, [isOpen]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleAddOrUpdate = async (e) => {
        e.preventDefault();
        if (!formData.name.trim()) return;

        setLoading(true);
        try {
            if (editingSupplier) {
                // Update
                const ref = doc(db, "suppliers", editingSupplier.id);
                await updateDocSync(ref, {
                    ...formData,
                    updatedAt: serverTimestamp()
                });
                success("Supplier updated successfully");
                setEditingSupplier(null);
            } else {
                // Add
                await addDocSync(collection(db, "suppliers"), {
                    ...formData,
                    createdAt: serverTimestamp()
                });
                success("Supplier added successfully");
            }
            setFormData({ name: '', mobile: '', location: '' });
        } catch (err) {
            console.error("Error saving supplier:", err);
            error("Failed to save supplier");
        } finally {
            setLoading(false);
        }
    };

    const handleEdit = (supplier) => {
        setEditingSupplier(supplier);
        setFormData({
            name: supplier.name,
            mobile: supplier.mobile || '',
            location: supplier.location || ''
        });
    };

    const handleCancelEdit = () => {
        setEditingSupplier(null);
        setFormData({ name: '', mobile: '', location: '' });
    };

    const handleDelete = async (id) => {
        if (window.confirm("Delete this supplier?")) {
            try {
                await deleteDocSync(doc(db, "suppliers", id));
                success("Supplier deleted");
            } catch (err) {
                console.error("Error deleting supplier:", err);
                error("Failed to delete supplier");
            }
        }
    };

    const openWhatsApp = (mobile) => {
        if (!mobile) return;
        const cleanNumber = mobile.replace(/\D/g, '');
        window.open(`https://wa.me/${cleanNumber}`, '_blank');
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-5xl overflow-hidden flex flex-col md:flex-row max-h-[85vh]">

                {/* Left Side: Form Area */}
                <div className="w-full md:w-1/3 bg-gray-50/80 p-6 md:p-8 flex flex-col border-b md:border-b-0 md:border-r border-gray-100 relative">
                    <div className="flex justify-between items-center mb-8">
                        <div>
                            <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-3">
                                <div className="p-2.5 bg-blue-100 rounded-xl text-blue-600 shadow-sm">
                                    <Truck size={24} />
                                </div>
                                Suppliers
                            </h2>
                            <p className="text-sm text-gray-500 mt-2">Manage distributor details</p>
                        </div>
                        <button onClick={onClose} className="md:hidden text-gray-400 hover:text-gray-900 transition-colors p-2 bg-white rounded-full shadow-sm">
                            <X size={20} />
                        </button>
                    </div>

                    <div className="flex-1 overflow-y-auto pr-2 -mr-2">
                        <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-5">
                                {editingSupplier ? 'Edit Supplier' : 'Add New Supplier'}
                            </h3>
                            <form onSubmit={handleAddOrUpdate} className="space-y-4">
                                <Input
                                    name="name"
                                    placeholder="Supplier Name *"
                                    value={formData.name}
                                    onChange={handleChange}
                                    autoFocus
                                    required
                                    className="h-12 border-gray-200"
                                />
                                <Input
                                    name="mobile"
                                    placeholder="Mobile Number"
                                    value={formData.mobile}
                                    onChange={handleChange}
                                    icon={Phone}
                                    className="h-12 border-gray-200"
                                />
                                <Input
                                    name="location"
                                    placeholder="Location / Address"
                                    value={formData.location}
                                    onChange={handleChange}
                                    icon={MapPin}
                                    className="h-12 border-gray-200"
                                />
                                <div className="flex gap-2 pt-2">
                                    <Button type="submit" isLoading={loading} className="flex-1 h-12 bg-blue-600 hover:bg-blue-700 shadow-md shadow-blue-200 text-sm font-semibold">
                                        {editingSupplier ? <Save size={18} className="mr-2" /> : <Plus size={18} className="mr-2" />}
                                        {editingSupplier ? 'Save Changes' : 'Create Supplier'}
                                    </Button>
                                    {editingSupplier && (
                                        <Button type="button" variant="secondary" onClick={handleCancelEdit} className="h-12 px-4 shadow-sm border border-gray-200 hover:bg-gray-50">
                                            <X size={18} className="text-gray-500" />
                                        </Button>
                                    )}
                                </div>
                            </form>
                        </div>
                    </div>
                </div>

                {/* Right Side: List Area */}
                <div className="w-full md:w-2/3 flex flex-col bg-[#FDFDFD]">
                    <div className="p-6 md:p-8 border-b border-gray-50 flex justify-between items-center hidden md:flex backdrop-blur-md bg-white/50 sticky top-0 z-10">
                        <h3 className="text-lg font-semibold text-gray-800">Supplier Directory</h3>
                        <button onClick={onClose} className="text-gray-400 hover:text-gray-900 transition-colors p-2 bg-gray-50 hover:bg-gray-100 rounded-full">
                            <X size={20} />
                        </button>
                    </div>

                    <div className="p-6 md:p-8 overflow-y-auto flex-1">
                        {suppliers.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-full text-gray-400 space-y-4 py-12">
                                <div className="p-6 bg-gray-50 rounded-full border border-gray-100">
                                    <Truck size={48} className="text-gray-300" />
                                </div>
                                <p className="font-medium text-gray-500">No suppliers found</p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {suppliers.map(supplier => (
                                    <div
                                        key={supplier.id}
                                        className={`flex flex-col p-5 rounded-2xl border transition-all duration-200 group relative
                                            ${editingSupplier?.id === supplier.id
                                                ? 'bg-blue-50 border-blue-200 ring-4 ring-blue-50 shadow-sm'
                                                : 'bg-white border-gray-200 hover:border-blue-200 hover:shadow-md hover:-translate-y-0.5'
                                            }
                                        `}
                                    >
                                        <div className="flex justify-between items-start mb-3">
                                            <h3 className={`font-bold text-lg leading-tight pr-12 ${editingSupplier?.id === supplier.id ? 'text-blue-800' : 'text-gray-800'}`}>
                                                {supplier.name}
                                            </h3>
                                            <div className="absolute top-4 right-4 flex gap-1 opacity-0 group-hover:opacity-100 transition-all duration-200 bg-white/80 backdrop-blur-sm rounded-lg p-0.5">
                                                <button
                                                    onClick={() => handleEdit(supplier)}
                                                    className="text-gray-400 hover:text-blue-600 p-1.5 hover:bg-blue-50 rounded-lg transition-colors"
                                                >
                                                    <Edit2 size={16} />
                                                </button>
                                                <button
                                                    onClick={() => handleDelete(supplier.id)}
                                                    className="text-gray-400 hover:text-red-600 p-1.5 hover:bg-red-50 rounded-lg transition-colors"
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>
                                        </div>
                                        <div className="space-y-2.5 text-sm">
                                            {supplier.mobile && (
                                                <div className="flex items-center gap-3">
                                                    <div className="p-1.5 bg-gray-50 rounded-lg text-gray-400">
                                                        <Phone size={14} />
                                                    </div>
                                                    <span className="font-medium text-gray-600">{supplier.mobile}</span>
                                                    <button
                                                        onClick={() => openWhatsApp(supplier.mobile)}
                                                        className="ml-auto text-green-600 bg-green-50 hover:bg-green-100 px-2.5 py-1 rounded-full transition-colors flex items-center gap-1.5 text-xs font-semibold"
                                                        title="Chat on WhatsApp"
                                                    >
                                                        <MessageCircle size={14} />
                                                        WhatsApp
                                                    </button>
                                                </div>
                                            )}
                                            {supplier.location && (
                                                <div className="flex items-start gap-3">
                                                    <div className="p-1.5 bg-gray-50 rounded-lg text-gray-400 shrink-0 mt-0.5">
                                                        <MapPin size={14} />
                                                    </div>
                                                    <span className="leading-snug text-gray-500">{supplier.location}</span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default SupplierManager;
