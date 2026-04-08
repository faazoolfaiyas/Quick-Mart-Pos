import React, { useState, useEffect } from 'react';
import { collection, doc, onSnapshot, query, orderBy, serverTimestamp } from 'firebase/firestore';
import { addDocSync, updateDocSync, deleteDocSync } from '../../../db/syncWrapper';
import { db } from '../../../db/firebase';
import { X, Plus, Trash2, Ruler, Edit2, Save } from 'lucide-react';
import Button from '../ui/Button';
import Input from '../ui/Input';
import { useToast } from '../../context/ToastContext';

const SizeManager = ({ isOpen, onClose }) => {
    const { success, error } = useToast();
    const [sizes, setSizes] = useState([]);
    const [newSize, setNewSize] = useState('');
    const [loading, setLoading] = useState(false);
    const [editingSize, setEditingSize] = useState(null); // { id, name }

    useEffect(() => {
        if (!isOpen) return;

        const q = query(collection(db, "sizes"), orderBy("createdAt", "desc"));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const data = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            setSizes(data);
        });

        return () => unsubscribe();
    }, [isOpen]);

    const handleAddOrUpdate = async (e) => {
        e.preventDefault();
        if (!newSize.trim()) return;

        setLoading(true);
        try {
            if (editingSize) {
                // Update
                const ref = doc(db, "sizes", editingSize.id);
                await updateDocSync(ref, {
                    name: newSize.trim(),
                    updatedAt: serverTimestamp()
                });
                success("Size updated successfully");
                setEditingSize(null);
            } else {
                // Add
                await addDocSync(collection(db, "sizes"), {
                    name: newSize.trim(),
                    createdAt: serverTimestamp()
                });
                success("Size added successfully");
            }
            setNewSize('');
        } catch (err) {
            console.error("Error saving size:", err);
            error("Failed to save size");
        } finally {
            setLoading(false);
        }
    };

    const handleEdit = (size) => {
        setEditingSize(size);
        setNewSize(size.name);
    };

    const handleCancelEdit = () => {
        setEditingSize(null);
        setNewSize('');
    };

    const handleDelete = async (id) => {
        if (window.confirm("Delete this size?")) {
            try {
                await deleteDocSync(doc(db, "sizes", id));
                success("Size deleted");
            } catch (err) {
                console.error("Error deleting size:", err);
                error("Failed to delete size");
            }
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col md:flex-row max-h-[85vh]">

                {/* Left Side: Form Area */}
                <div className="w-full md:w-1/3 bg-gray-50/80 p-6 md:p-8 flex flex-col border-b md:border-b-0 md:border-r border-gray-100 relative">
                    <div className="flex justify-between items-center mb-8">
                        <div>
                            <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-3">
                                <div className="p-2.5 bg-blue-100 rounded-xl text-blue-600 shadow-sm">
                                    <Ruler size={24} />
                                </div>
                                Manage Sizes
                            </h2>
                            <p className="text-sm text-gray-500 mt-2">Product sizes / dimensions</p>
                        </div>
                        <button onClick={onClose} className="md:hidden text-gray-400 hover:text-gray-900 transition-colors p-2 bg-white rounded-full shadow-sm">
                            <X size={20} />
                        </button>
                    </div>

                    <div className="flex-1">
                        <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-5">
                                {editingSize ? 'Edit Size' : 'Add New Size'}
                            </h3>
                            <form onSubmit={handleAddOrUpdate} className="space-y-5">
                                <div className="space-y-1">
                                    <Input
                                        placeholder="Size (e.g., S, M, L, XL)"
                                        value={newSize}
                                        onChange={(e) => setNewSize(e.target.value)}
                                        autoFocus
                                        className="h-12"
                                    />
                                </div>
                                <div className="flex gap-2 pt-2">
                                    <Button type="submit" isLoading={loading} disabled={!newSize.trim()} className="flex-1 h-12 bg-blue-600 hover:bg-blue-700 shadow-md shadow-blue-200 text-sm font-semibold">
                                        {editingSize ? <Save size={18} className="mr-2" /> : <Plus size={18} className="mr-2" />}
                                        {editingSize ? 'Save Changes' : 'Create Size'}
                                    </Button>
                                    {editingSize && (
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
                        <h3 className="text-lg font-semibold text-gray-800">Existing Sizes</h3>
                        <button onClick={onClose} className="text-gray-400 hover:text-gray-900 transition-colors p-2 bg-gray-50 hover:bg-gray-100 rounded-full">
                            <X size={20} />
                        </button>
                    </div>

                    <div className="p-6 md:p-8 overflow-y-auto flex-1">
                        {sizes.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-full text-gray-400 space-y-4 py-12">
                                <div className="p-6 bg-gray-50 rounded-full border border-gray-100">
                                    <Ruler size={48} className="text-gray-300" />
                                </div>
                                <p className="font-medium text-gray-500">No sizes found</p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                                {sizes.map(size => (
                                    <div
                                        key={size.id}
                                        className={`flex items-center justify-between p-4 rounded-2xl border transition-all duration-200 group
                                            ${editingSize?.id === size.id
                                                ? 'bg-blue-50 border-blue-200 ring-4 ring-blue-50 shadow-sm'
                                                : 'bg-white border-gray-200 hover:border-blue-200 hover:shadow-md hover:-translate-y-0.5'
                                            }
                                        `}
                                    >
                                        <div className="flex items-center gap-2 overflow-hidden">
                                            <span className={`font-bold text-lg truncate ${editingSize?.id === size.id ? 'text-blue-800' : 'text-gray-800'}`}>
                                                {size.name}
                                            </span>
                                        </div>
                                        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-all duration-200">
                                            <button
                                                onClick={() => handleEdit(size)}
                                                className="text-gray-400 hover:text-indigo-600 p-1.5 hover:bg-indigo-50 rounded-lg transition-colors"
                                            >
                                                <Edit2 size={16} />
                                            </button>
                                            <button
                                                onClick={() => handleDelete(size.id)}
                                                className="text-gray-400 hover:text-red-600 p-1.5 hover:bg-red-50 rounded-lg transition-colors"
                                            >
                                                <Trash2 size={16} />
                                            </button>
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

export default SizeManager;
