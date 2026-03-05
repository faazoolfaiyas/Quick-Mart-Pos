import React, { useState, useEffect } from 'react';
import { doc, getDoc, setDoc, collection, addDoc, deleteDoc, updateDoc } from 'firebase/firestore';
import { db } from '../../../db/firebase';
import { useToast } from '../../context/ToastContext';
import { useSettings } from '../../context/SettingsContext';
import { Save, Building, User, Shield, Store, Plus, Edit2, Trash2, X, MapPin, Phone, Mail } from 'lucide-react';
import Button from '../ui/Button';
import Input from '../ui/Input';
import { motion, AnimatePresence } from 'framer-motion';

const Settings = () => {
    const { success, error } = useToast();
    const { storeSettings, stores } = useSettings();
    const [loading, setLoading] = useState(false);

    // Store Profile State
    const [storeProfile, setStoreProfile] = useState(storeSettings);

    // Store Management State
    const [isStoreModalOpen, setIsStoreModalOpen] = useState(false);
    const [editingStore, setEditingStore] = useState(null);
    const [storeForm, setStoreForm] = useState({ name: '', address: '', phone: '', email: '' });
    const [storeActionLoading, setStoreActionLoading] = useState(false);

    // Mock User State (In a real app, this comes from Auth Context)
    const [userProfile, setUserProfile] = useState({
        name: 'Admin User',
        email: 'admin@quickmart.com',
        role: 'Administrator'
    });

    useEffect(() => {
        if (storeSettings) {
            setStoreProfile(storeSettings);
        }
    }, [storeSettings]);

    const handleChange = (e) => {
        const { id, value } = e.target;
        setStoreProfile(prev => ({ ...prev, [id]: value }));
    };

    const handleSave = async (e) => {
        e.preventDefault();
        setLoading(true);
        try {
            await setDoc(doc(db, "settings", "storeProfile"), storeProfile);
            success("Store profile updated successfully");
        } catch (err) {
            console.error("Error saving settings:", err);
            error("Failed to save settings");
        } finally {
            setLoading(false);
        }
    };

    // Store Management Functions
    const handleOpenStoreModal = (store = null) => {
        if (store) {
            setEditingStore(store);
            setStoreForm({ name: store.name || '', address: store.address || '', phone: store.phone || '', email: store.email || '' });
        } else {
            setEditingStore(null);
            setStoreForm({ name: '', address: '', phone: '', email: '' });
        }
        setIsStoreModalOpen(true);
    };

    const handleCloseStoreModal = () => {
        setIsStoreModalOpen(false);
        setEditingStore(null);
        setStoreForm({ name: '', address: '', phone: '', email: '' });
    };

    const handleStoreFormChange = (e) => {
        const { id, value } = e.target;
        setStoreForm(prev => ({ ...prev, [id]: value }));
    };

    const handleSaveStore = async (e) => {
        e.preventDefault();
        setStoreActionLoading(true);
        try {
            if (editingStore) {
                await updateDoc(doc(db, "stores", editingStore.id), storeForm);
                success("Store updated successfully");
            } else {
                await addDoc(collection(db, "stores"), storeForm);
                success("Store added successfully");
            }
            handleCloseStoreModal();
        } catch (err) {
            console.error("Error saving store:", err);
            error("Failed to save store");
        } finally {
            setStoreActionLoading(false);
        }
    };

    const handleDeleteStore = async (storeId) => {
        if (window.confirm("Are you sure you want to delete this store? This action cannot be undone.")) {
            try {
                await deleteDoc(doc(db, "stores", storeId));
                success("Store deleted successfully");
            } catch (err) {
                console.error("Error deleting store:", err);
                error("Failed to delete store");
            }
        }
    };

    return (
        <div className="h-full overflow-y-auto pr-2 max-w-4xl mx-auto space-y-8 pb-10">
            <header>
                <h1 className="text-2xl font-bold text-gray-800">Settings</h1>
                <p className="text-gray-500">Manage your store preferences and account</p>
            </header>

            {/* Store Profile Section */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="p-6 border-b border-gray-50 bg-gray-50/50 flex items-center gap-3">
                    <div className="p-2 bg-purple-100 text-purple-600 rounded-lg">
                        <Building size={20} />
                    </div>
                    <h2 className="text-lg font-bold text-gray-800">Store Profile</h2>
                </div>

                <form onSubmit={handleSave} className="p-6 space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <Input
                            id="storeName"
                            label="Store Name"
                            value={storeProfile.storeName}
                            onChange={handleChange}
                            required
                        />
                        <Input
                            id="currencySymbol"
                            label="Currency Symbol"
                            value={storeProfile.currencySymbol}
                            onChange={handleChange}
                            placeholder="$"
                        />
                        <div className="md:col-span-2">
                            <Input
                                id="address"
                                label="Address"
                                value={storeProfile.address}
                                onChange={handleChange}
                            />
                        </div>
                        <Input
                            id="phone"
                            label="Phone Number"
                            value={storeProfile.phone}
                            onChange={handleChange}
                        />
                        <Input
                            id="email"
                            label="Store Email"
                            type="email"
                            value={storeProfile.email}
                            onChange={handleChange}
                        />
                    </div>

                    <div className="flex justify-end pt-4">
                        <Button type="submit" isLoading={loading}>
                            <Save size={18} className="mr-2" />
                            Save Changes
                        </Button>
                    </div>
                </form>
            </div>

            {/* User Profile Section (Read Only for now) */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="p-6 border-b border-gray-50 bg-gray-50/50 flex items-center gap-3">
                    <div className="p-2 bg-blue-100 text-blue-600 rounded-lg">
                        <User size={20} />
                    </div>
                    <h2 className="text-lg font-bold text-gray-800">Your Account</h2>
                </div>

                <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                        <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">Name</label>
                        <p className="font-semibold text-gray-800 mt-1">{userProfile.name}</p>
                    </div>
                    <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                        <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">Email</label>
                        <p className="font-semibold text-gray-800 mt-1">{userProfile.email}</p>
                    </div>
                    <div className="p-4 bg-gray-50 rounded-xl border border-gray-100 flex items-center gap-3">
                        <div className="p-2 bg-green-100 text-green-600 rounded-full">
                            <Shield size={16} />
                        </div>
                        <div>
                            <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">Role</label>
                            <p className="font-semibold text-gray-800">{userProfile.role}</p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Store Branches Section */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="p-6 border-b border-gray-50 bg-gray-50/50 flex justify-between items-center">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-orange-100 text-orange-600 rounded-lg">
                            <Store size={20} />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-gray-800">Store Branches</h2>
                            <p className="text-xs text-gray-500">Manage multiple physical locations</p>
                        </div>
                    </div>
                    <Button onClick={() => handleOpenStoreModal()} className="bg-orange-500 hover:bg-orange-600">
                        <Plus size={18} className="mr-2" /> Add Store
                    </Button>
                </div>

                <div className="p-6">
                    {stores && stores.length > 0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            <AnimatePresence>
                                {stores.map((store, index) => (
                                    <motion.div
                                        key={store.id}
                                        initial={{ opacity: 0, y: 16 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, scale: 0.95 }}
                                        transition={{ duration: 0.2, delay: index * 0.05 }}
                                        className="border border-gray-200 rounded-xl p-4 flex flex-col hover:shadow-lg hover:border-orange-200 transition-all duration-200 relative group bg-white"
                                    >
                                        <div className="flex items-start justify-between mb-3">
                                            <div className="p-2 bg-orange-100 rounded-lg text-orange-600 shrink-0">
                                                <Store size={18} />
                                            </div>
                                            {/* Actions — visible on hover */}
                                            <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                <button
                                                    onClick={() => handleOpenStoreModal(store)}
                                                    className="p-1.5 bg-white hover:bg-blue-50 hover:text-blue-600 text-gray-500 rounded-lg shadow-sm border border-gray-200 transition-colors"
                                                >
                                                    <Edit2 size={13} />
                                                </button>
                                                <button
                                                    onClick={() => handleDeleteStore(store.id)}
                                                    className="p-1.5 bg-white hover:bg-red-50 hover:text-red-600 text-gray-500 rounded-lg shadow-sm border border-gray-200 transition-colors"
                                                >
                                                    <Trash2 size={13} />
                                                </button>
                                            </div>
                                        </div>

                                        <h3 className="font-bold text-gray-800 text-base leading-tight mb-1">{store.name}</h3>
                                        <div className="flex items-start gap-1.5 text-xs text-gray-500 mb-1">
                                            <MapPin size={12} className="mt-0.5 shrink-0 text-gray-400" />
                                            <span className="line-clamp-2 leading-tight">{store.address || 'No address set'}</span>
                                        </div>

                                        <div className="mt-auto pt-3 border-t border-gray-50 flex flex-col gap-1">
                                            {store.phone && (
                                                <div className="flex items-center gap-1.5 text-xs text-gray-500">
                                                    <Phone size={11} className="text-gray-400 shrink-0" />
                                                    <span>{store.phone}</span>
                                                </div>
                                            )}
                                            {store.email && (
                                                <div className="flex items-center gap-1.5 text-xs text-gray-500">
                                                    <Mail size={11} className="text-gray-400 shrink-0" />
                                                    <span className="truncate">{store.email}</span>
                                                </div>
                                            )}
                                        </div>
                                    </motion.div>
                                ))}
                            </AnimatePresence>
                        </div>
                    ) : (
                        <div className="text-center py-10 bg-gray-50 border border-dashed border-gray-200 rounded-xl">
                            <Store size={40} className="mx-auto text-gray-300 mb-3" />
                            <p className="text-gray-500 font-medium">No stores added yet</p>
                            <p className="text-sm text-gray-400 mt-1">Add your first branch to start mapping orders to locations.</p>
                        </div>
                    )}
                </div>
            </div>

            {/* Store Form Modal */}
            {isStoreModalOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in">
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden flex flex-col">
                        <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                                <Store size={20} className="text-orange-500" />
                                {editingStore ? 'Edit Store' : 'Add New Store'}
                            </h3>
                            <button onClick={handleCloseStoreModal} className="text-gray-400 hover:text-gray-600">
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleSaveStore} className="p-5 space-y-4">
                            <Input
                                id="name"
                                label="Store Name"
                                value={storeForm.name}
                                onChange={handleStoreFormChange}
                                required
                                autoFocus
                            />
                            <Input
                                id="address"
                                label="Address"
                                value={storeForm.address}
                                onChange={handleStoreFormChange}
                            />
                            <div className="grid grid-cols-2 gap-4">
                                <Input
                                    id="phone"
                                    label="Phone Number"
                                    value={storeForm.phone}
                                    onChange={handleStoreFormChange}
                                />
                                <Input
                                    id="email"
                                    label="Email"
                                    type="email"
                                    value={storeForm.email}
                                    onChange={handleStoreFormChange}
                                />
                            </div>

                            <div className="pt-4 flex justify-end gap-3 border-t border-gray-100 mt-6">
                                <Button type="button" variant="secondary" onClick={handleCloseStoreModal}>Cancel</Button>
                                <Button type="submit" isLoading={storeActionLoading} className="bg-orange-500 hover:bg-orange-600">
                                    {editingStore ? 'Save Changes' : 'Create Store'}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <div className="text-center text-sm text-gray-400 pt-8">
                Quick Mart POS v1.0.0 • Built with Electron & Firebase
            </div>
        </div>
    );
};

export default Settings;
