import React, { useState } from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../../../db/firebase';
import { useToast } from '../../context/ToastContext';
import { ArrowLeft } from 'lucide-react';
import Input from '../ui/Input';
import Button from '../ui/Button';

const RecoverForm = ({ onSwitch }) => {
    const [loading, setLoading] = useState(false);
    const [sent, setSent] = useState(false);
    const [email, setEmail] = useState('');
    const { success, error: toastError } = useToast();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);

        try {
            await sendPasswordResetEmail(auth, email);
            setSent(true);
            success("Reset link sent! Check your email.");
        } catch (err) {
            console.error("Recover password error:", err);
            toastError(err.message.replace('Firebase: ', ''));
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-6">
            <div className="text-center">
                <h2 className="text-2xl font-bold text-gray-900">Reset password</h2>
                <p className="mt-2 text-sm text-gray-600">
                    {sent
                        ? "We've sent you a reset link. Please check your email."
                        : "Enter your email and we'll send you a reset link."
                    }
                </p>
            </div>

            {!sent ? (
                <form onSubmit={handleSubmit} className="space-y-5">
                    <Input
                        id="email"
                        type="email"
                        label="Email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                    />

                    <Button type="submit" className="w-full" isLoading={loading}>
                        Send reset link
                    </Button>
                </form>
            ) : (
                <div className="flex flex-col gap-3">
                    <Button onClick={() => setSent(false)} variant="outline" className="w-full">
                        Try another email
                    </Button>
                </div>
            )}

            <div className="text-center">
                <button
                    onClick={() => onSwitch('login')}
                    className="inline-flex items-center text-sm font-medium text-gray-600 hover:text-gray-900"
                >
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to log in
                </button>
            </div>
        </div>
    );
};

export default RecoverForm;
