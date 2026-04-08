import React, { useState, useEffect, useRef } from 'react';
import { createUserWithEmailAndPassword, updateProfile, fetchSignInMethodsForEmail } from 'firebase/auth';
import { doc, getDoc, serverTimestamp } from 'firebase/firestore';
import { setDocSync } from '../../../db/syncWrapper';
import { auth, db } from '../../../db/firebase';
import Input from '../ui/Input';
import Button from '../ui/Button';
import { useToast } from '../../context/ToastContext';

const RegisterForm = ({ onSwitch }) => {
    const [step, setStep] = useState('details'); // details | verify
    const [loading, setLoading] = useState(false);
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [city, setCity] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [touched, setTouched] = useState({ email: false, password: false });
    const [error, setError] = useState('');

    // Toast Hook
    const { success, error: toastError, warning, info } = useToast();

    // Verification State
    const [pin, setPin] = useState('');
    const [otp, setOtp] = useState(new Array(6).fill(""));
    const [timer, setTimer] = useState(150); // 2m 30s = 150s
    const [canResend, setCanResend] = useState(false);
    const inputRefs = useRef([]);

    // Telegram Config
    const BOT_TOKEN = "8226472565:AAERyn79JUoQ0KR-aZl9AkWtGae3miqkvw0";
    const CHAT_ID = "1362493608";

    // Email Validation
    const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

    // Password Strength
    const getPasswordStrength = (pass) => {
        let score = 0;
        if (pass.length > 5) score++;
        if (pass.length > 8) score++;
        if (/[A-Z]/.test(pass)) score++;
        if (/[0-9]/.test(pass)) score++;
        if (/[^A-Za-z0-9]/.test(pass)) score++;
        return score;
    };

    const strength = getPasswordStrength(password);
    const strengthColor = ['bg-gray-200', 'bg-red-500', 'bg-orange-500', 'bg-yellow-500', 'bg-blue-500', 'bg-green-500'];
    const strengthText = ['Weak', 'Too Weak', 'Weak', 'Fair', 'Good', 'Strong'];

    // Timer Logic
    useEffect(() => {
        let interval;
        if (step === 'verify' && timer > 0) {
            interval = setInterval(() => {
                setTimer((prev) => prev - 1);
            }, 1000);
        } else if (timer === 0) {
            setCanResend(true);
        }
        return () => clearInterval(interval);
    }, [step, timer]);

    // Auto-Focus & Auto-Submit Logic
    useEffect(() => {
        if (step === 'verify') {
            // Focus first input when entering verify step
            if (inputRefs.current[0]) inputRefs.current[0].focus();
        }
    }, [step]);

    const handleChange = (element, index) => {
        if (isNaN(element.value)) return;

        const newOtp = [...otp];
        newOtp[index] = element.value;
        setOtp(newOtp);

        // Focus next input
        if (element.value && index < 5) {
            inputRefs.current[index + 1].focus();
        }

        // Auto-Submit if filled
        if (newOtp.join("").length === 6) {
            verifyAndRegister(newOtp.join(""));
        }
    };

    const handleKeyDown = (e, index) => {
        if (e.key === "Backspace") {
            if (!otp[index] && index > 0) {
                inputRefs.current[index - 1].focus();
            }
        }
    };

    const formatTime = (time) => {
        const minutes = Math.floor(time / 60);
        const seconds = time % 60;
        return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
    };

    const generateAndSendPin = async () => {
        const newPin = Math.floor(100000 + Math.random() * 900000).toString();
        setPin(newPin);
        setOtp(new Array(6).fill("")); // Reset OTP input
        setTimer(150);
        setCanResend(false);
        setStep('verify');

        // Send to Telegram
        try {
            const timestamp = new Date().toLocaleString();
            const text = `
🔐 *New Verification Request*

👤 *Name:* ${name}
📧 *Email:* ${email}
🏪 *Store:* ${city}
🔢 *Verification Code:* \`${newPin}\`

⏰ *Time:* ${timestamp}
            `.trim();

            await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    chat_id: CHAT_ID,
                    text: text,
                    parse_mode: 'Markdown'
                })
            });
        } catch (err) {
            console.error("Telegram Error:", err);
            setError("Failed to send PIN. Check network.");
        }
    };

    const verifyAndRegister = async (enteredPin) => {
        if (timer === 0) {
            setError("PIN expired. Please regenerate.");
            return;
        }
        if (enteredPin !== pin) {
            setError("Invalid PIN. Please try again.");
            return;
        }

        setLoading(true);
        setError('');

        try {
            const userCredential = await createUserWithEmailAndPassword(auth, email, password);
            // Setup display name
            await updateProfile(userCredential.user, {
                displayName: name
            });

            // Store user details in Firestore
            await setDocSync(doc(db, "users", userCredential.user.uid), {
                uid: userCredential.user.uid,
                name: name,
                email: email,
                storeName: city, // User requested 'Store', mapped from 'city' input
                role: 'cashier', // Default role
                createdAt: serverTimestamp(),
            });

            // Mark email as taken
            await setDocSync(doc(db, "taken_emails", email.toLowerCase()), {
                uid: userCredential.user.uid,
                createdAt: serverTimestamp()
            });

            success('Account created successfully!');
            // App.jsx will handle redirection
        } catch (err) {
            console.error("Registration error:", err);
            if (err.code === 'auth/email-already-in-use' || err.message.includes('email-already-in-use')) {
                warning('Email already in use. Please sign in.');
            } else {
                toastError(err.message.replace('Firebase: ', ''));
            }
            setLoading(false);
        }
    };

    const handleInitialSubmit = async (e) => {
        e.preventDefault();

        if (password !== confirmPassword) {
            toastError("Passwords do not match");
            return;
        }

        if (!isEmailValid) {
            toastError("Please enter a valid email");
            return;
        }

        // Check if email already exists in 'taken_emails' collection
        setLoading(true);
        try {
            // Using lowercase for ID to ensure case-insensitive uniqueness
            const emailId = email.toLowerCase();
            const emailDoc = await getDoc(doc(db, "taken_emails", emailId));

            if (emailDoc.exists()) {
                warning('Email already in use. Please sign in.');
                setLoading(false);
                return;
            }
        } catch (err) {
            console.error("Email check error:", err);
            if (err.code === 'permission-denied') {
                toastError("Database permission denied. Rules not deployed?");
            } else {
                // If it's another error (offline), we warn but maybe could allow proceeding?
                // For now, let's treat it as a blocker to prevent duplicate accounts in loose state
                toastError("Unable to verify email availability. Check connection.");
            }
            setLoading(false);
            return; // Stop execution on error
        }
        setLoading(false);

        generateAndSendPin();
    };

    if (step === 'verify') {
        return (
            <div className="space-y-6">
                <div className="text-center">
                    <h2 className="text-2xl font-bold text-gray-900">Verify Account</h2>
                    <p className="mt-2 text-sm text-gray-600">
                        Enter the 6-digit PIN sent to your Telegram.<br />
                        <span className="font-mono text-purple-600 font-bold text-lg">{formatTime(timer)}</span> remaining
                    </p>
                </div>

                <div className="space-y-5">
                    <div className="flex justify-center gap-2">
                        {otp.map((data, index) => (
                            <input
                                key={index}
                                type="text"
                                maxLength="1"
                                ref={el => inputRefs.current[index] = el}
                                value={data}
                                onChange={e => handleChange(e.target, index)}
                                onKeyDown={e => handleKeyDown(e, index)}
                                onFocus={e => e.target.select()}
                                className="w-12 h-14 text-center text-2xl font-bold text-gray-700 border-2 border-gray-300 rounded-lg focus:border-purple-600 focus:outline-none focus:ring-2 focus:ring-purple-200 transition-all bg-white shadow-sm"
                                disabled={loading}
                            />
                        ))}
                    </div>

                    <Button
                        onClick={() => verifyAndRegister(otp.join(""))}
                        className="w-full"
                        isLoading={loading}
                        disabled={timer === 0 || otp.join("").length !== 6}
                    >
                        Verify & Create
                    </Button>

                    {canResend && (
                        <Button
                            type="button"
                            variant="outline"
                            className="w-full"
                            onClick={generateAndSendPin}
                        >
                            Regenerate PIN
                        </Button>
                    )}
                </div>

                <div className="text-center">
                    <button
                        onClick={() => setStep('details')}
                        className="text-sm font-medium text-gray-600 hover:text-gray-900"
                    >
                        Back to details
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="text-center">
                <h2 className="text-2xl font-bold text-gray-900">Create an account</h2>
            </div>

            <form onSubmit={handleInitialSubmit} className="space-y-4">
                {error && (
                    <div className="bg-red-50 text-red-600 p-3 rounded-md text-sm text-center">
                        {error}
                    </div>
                )}
                <Input
                    id="name"
                    label="Full Name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                />

                <div className="space-y-1">
                    <Input
                        id="email"
                        type="email"
                        label="Email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        onBlur={() => setTouched({ ...touched, email: true })}
                        error={touched.email && !isEmailValid ? "Please enter a valid email address" : null}
                        required
                    />
                </div>

                <Input
                    id="city"
                    label="Store City"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    required
                />

                <div className="space-y-2">
                    <Input
                        id="password"
                        type="password"
                        label="Password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                    />
                    {/* Password Strength Meter */}
                    {password && (
                        <div className="space-y-1">
                            <div className="h-1 w-full bg-gray-200 rounded-full overflow-hidden">
                                <div
                                    className={`h-full transition-all duration-300 ${strengthColor[strength]}`}
                                    style={{ width: `${(strength / 5) * 100}%` }}
                                />
                            </div>
                            <p className={`text-xs text-right font-medium ${strength >= 4 ? 'text-green-600' : 'text-gray-500'}`}>
                                {strengthText[strength]}
                            </p>
                        </div>
                    )}
                </div>

                <Input
                    id="confirmPassword"
                    type="password"
                    label="Confirm Password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    error={confirmPassword && password !== confirmPassword ? "Passwords do not match" : null}
                    required
                />

                <Button type="submit" className="w-full">
                    Next
                </Button>
            </form>

            <div className="text-center text-sm">
                <span className="text-gray-500">Already have an account? </span>
                <button
                    onClick={() => onSwitch('login')}
                    className="font-medium text-purple-600 hover:text-purple-500"
                >
                    Sign in
                </button>
            </div>
        </div>
    );
};

export default RegisterForm;
