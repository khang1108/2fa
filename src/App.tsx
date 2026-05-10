import { useState, useEffect } from 'react';
import * as OTPAuth from 'otpauth';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Shield, 
  Plus, 
  Trash2, 
  Copy, 
  Check, 
  Key, 
  AlertCircle,
  Info,
  Github,
  LogIn,
  LogOut,
  Loader2
} from 'lucide-react';
import { OTPAccount } from './types';

// Firebase Imports
import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  signInWithPopup, 
  GoogleAuthProvider, 
  onAuthStateChanged,
  signOut,
  User
} from 'firebase/auth';
import { 
  getFirestore, 
  collection, 
  onSnapshot, 
  addDoc, 
  deleteDoc, 
  doc, 
  query, 
  orderBy,
  serverTimestamp
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
const googleProvider = new GoogleAuthProvider();

import { doc, getDocFromServer } from 'firebase/firestore';

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'system', 'connection'));
  } catch (error) {
    if(error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration.");
    }
  }
}
testConnection();

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export default function App() {
  const [activeTab, setActiveTab] = useState<'auth' | 'support'>('auth');
  const [accounts, setAccounts] = useState<OTPAccount[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newIssuer, setNewIssuer] = useState('');
  const [newSecret, setNewSecret] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(Date.now());
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const ADMIN_EMAIL = 'nguyenphuc.khang110806@gmail.com';
  const isAdmin = currentUser?.email === ADMIN_EMAIL;

  // Sync Auth State
  useEffect(() => {
    return onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
    });
  }, []);

  // Sync Accounts from Firestore
  useEffect(() => {
    const q = query(collection(db, 'accounts'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as OTPAccount[];
      setAccounts(docs);
      setIsLoading(false);
    }, (err) => {
      handleFirestoreError(err, OperationType.LIST, 'accounts');
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Update timer every second
  useEffect(() => {
    const interval = setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (e) {
      console.error('Login failed', e);
    }
  };

  const handleLogout = () => signOut(auth);

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    
    setError(null);
    const secretTrimmed = newSecret.replace(/\s/g, '').toUpperCase();

    if (!secretTrimmed || !newLabel) {
      setError('Label and Secret are required');
      return;
    }

    try {
      // Validate secret
      new OTPAuth.TOTP({ secret: secretTrimmed });
      
      await addDoc(collection(db, 'accounts'), {
        label: newLabel,
        issuer: newIssuer || 'Other',
        secret: secretTrimmed,
        ownerId: currentUser?.uid,
        createdAt: serverTimestamp(),
      });

      setNewLabel('');
      setNewIssuer('');
      setNewSecret('');
      setIsAdding(false);
    } catch (e) {
      if (e instanceof Error && e.message.includes('permission-denied')) {
        handleFirestoreError(e, OperationType.CREATE, 'accounts');
      }
      setError('Invalid secret key or permission denied.');
    }
  };

  const deleteAccount = async (id: string) => {
    if (!isAdmin) return;
    if (confirm('Delete this shared account key?')) {
      try {
        await deleteDoc(doc(db, 'accounts', id));
      } catch (e) {
        handleFirestoreError(e, OperationType.DELETE, `accounts/${id}`);
      }
    }
  };

  const copyToClipboard = (code: string, id: string) => {
    navigator.clipboard.writeText(code);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="min-h-screen bg-[#E4E3E0] text-[#141414] font-sans selection:bg-[#141414] selection:text-[#E4E3E0] flex flex-col">
      {/* Header */}
      <header className="border-b border-[#141414] p-6 flex justify-between items-center bg-white/50 backdrop-blur-sm sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <div className="bg-[#141414] p-2 rounded-lg cursor-pointer" onClick={() => {setActiveTab('auth'); setIsAdding(false);}}>
            <Shield className="text-white w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight uppercase leading-none">NovaAuth</h1>
            <span className="text-[10px] font-mono opacity-50 uppercase tracking-widest">v2.0.0 // Global Hub</span>
          </div>
        </div>
        
        <nav className="hidden md:flex bg-[#141414]/5 rounded-full p-1 gap-1">
          <button 
            onClick={() => setActiveTab('auth')}
            className={`px-6 py-1.5 rounded-full text-xs font-bold transition-all ${activeTab === 'auth' ? 'bg-[#141414] text-white' : 'hover:bg-[#141414]/10'}`}
          >
            AUTHENTICATOR
          </button>
          <button 
            onClick={() => {setActiveTab('support'); setIsAdding(false);}}
            className={`px-6 py-1.5 rounded-full text-xs font-bold transition-all ${activeTab === 'support' ? 'bg-[#141414] text-white' : 'hover:bg-[#141414]/10'}`}
          >
            SUPPORT
          </button>
        </nav>

        <div className="flex items-center gap-4">
          {isAdmin && activeTab === 'auth' && (
            <button 
              onClick={() => setIsAdding(!isAdding)}
              className="flex items-center gap-2 bg-[#141414] text-white px-4 py-2 rounded-full hover:opacity-90 transition-all font-bold text-sm"
              id="toggle-add-btn"
            >
              {isAdding ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {isAdding ? 'Done' : 'New Global Key'}
            </button>
          )}
          
          <button 
            onClick={() => setActiveTab(activeTab === 'auth' ? 'support' : 'auth')}
            className="md:hidden p-2 rounded-full border border-[#141414]/20"
          >
            {activeTab === 'auth' ? <Info className="w-5 h-5" /> : <Shield className="w-5 h-5" />}
          </button>
        </div>
      </header>

      <main className="flex-grow max-w-4xl mx-auto w-full p-6 md:p-12">
        <AnimatePresence mode="wait">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-40 gap-4 opacity-20">
              <Loader2 className="w-12 h-12 animate-spin" />
              <span className="font-mono text-[10px] tracking-widest uppercase">Deciphering...</span>
            </div>
          ) : activeTab === 'support' ? (
            <motion.div 
              key="support-view"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="flex flex-col items-center"
            >
              <div className="bg-white border border-[#141414] rounded-[40px] p-8 md:p-12 shadow-[12px_12px_0px_#141414] max-w-lg w-full text-center relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-2 bg-[#141414]" />
                
                <h2 className="text-3xl font-bold font-serif italic mb-2">Support Project</h2>
                <p className="text-sm opacity-50 mb-10">Scan to support the developer via VietQR</p>
                
                <div className="relative group bg-[#E4E3E0]/30 p-6 rounded-3xl mb-8">
                  <img 
                    src="https://img.vietqr.io/image/techcombank-1108200628-compact.png?accountName=NGUYEN%20PHUC%20KHANG" 
                    alt="VietQR Techcombank"
                    className="w-full h-auto rounded-xl mx-auto border-4 border-white shadow-lg"
                    referrerPolicy="no-referrer"
                  />
                  <div className="mt-6 space-y-1">
                    <p className="text-xs font-mono font-bold tracking-widest opacity-40 uppercase">Account Details</p>
                    <p className="text-lg font-bold">Techcombank</p>
                    <p className="text-xl font-mono font-black tracking-tighter">1108 2006 28</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4">
                  <div className="flex items-center gap-4 p-4 rounded-2xl border border-[#141414]/5 bg-[#fcfcfc] text-left">
                    <div className="bg-[#141414] p-2 rounded-lg text-white">
                      <Shield className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider opacity-60">Verified Dev</p>
                      <p className="text-[10px] opacity-40 truncate">v2.0 Global Server // Secured Hub</p>
                    </div>
                  </div>
                </div>
              </div>
              
              <button 
                onClick={() => setActiveTab('auth')}
                className="mt-12 text-sm font-bold border-b-2 border-[#141414] pb-1 hover:opacity-50 transition-opacity"
              >
                BACK TO AUTHENTICATOR
              </button>
            </motion.div>
          ) : isAdding ? (
            <motion.div 
              key="add-form"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.02 }}
              className="bg-white border border-[#141414] rounded-2xl p-8 shadow-[8px_8px_0px_#141414]"
            >
              <div className="mb-8 border-b border-[#141414]/5 pb-6">
                <h2 className="text-2xl font-bold tracking-tight italic font-serif">Public Setup</h2>
                <p className="text-sm opacity-60">This key will be visible to everyone visiting this domain.</p>
              </div>

              <form onSubmit={handleAddAccount} className="space-y-8">
                <div className="grid md:grid-cols-2 gap-8">
                  <div className="space-y-2">
                    <label className="text-[11px] font-mono uppercase tracking-widest opacity-50 block font-bold">Account Label</label>
                    <input 
                      type="text"
                      placeholder="e.g. ChatGPT Primary"
                      value={newLabel}
                      onChange={e => setNewLabel(e.target.value)}
                      className="w-full bg-[#fcfcfc] border-b-2 border-[#141414]/10 px-0 py-3 focus:outline-none focus:border-[#141414] transition-all text-lg font-medium"
                      autoFocus
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[11px] font-mono uppercase tracking-widest opacity-50 block font-bold">Issuer</label>
                    <input 
                      type="text"
                      placeholder="e.g. OpenAI"
                      value={newIssuer}
                      onChange={e => setNewIssuer(e.target.value)}
                      className="w-full bg-[#fcfcfc] border-b-2 border-[#141414]/10 px-0 py-3 focus:outline-none focus:border-[#141414] transition-all text-lg font-medium"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[11px] font-mono uppercase tracking-widest opacity-50 block font-bold">Secret Key</label>
                  <div className="relative">
                    <input 
                      type="text"
                      placeholder="JBSW Y3DP EHPK 3PXP"
                      value={newSecret}
                      onChange={e => setNewSecret(e.target.value)}
                      className="w-full bg-[#fcfcfc] border-b-2 border-[#141414]/10 px-0 py-3 pr-12 focus:outline-none focus:border-[#141414] transition-all font-mono tracking-widest text-xl"
                    />
                    <Key className="absolute right-0 top-1/2 -translate-y-1/2 w-5 h-5 opacity-20" />
                  </div>
                </div>

                {error && (
                  <motion.div className="bg-red-50 text-red-600 p-4 rounded-xl flex gap-3 items-start border border-red-100 italic text-sm">
                    <AlertCircle className="w-5 h-5" />
                    <p>{error}</p>
                  </motion.div>
                )}

                <div className="flex justify-end gap-4 pt-8">
                  <button type="button" onClick={() => setIsAdding(false)} className="px-8 py-3 rounded-xl border border-[#141414]/20 hover:bg-[#141414]/5 transition-all font-bold">Cancel</button>
                  <button type="submit" className="bg-[#141414] text-white px-10 py-3 rounded-xl hover:opacity-90 transition-all font-bold shadow-[6px_6px_0px_rgba(20,20,20,0.2)]">Publish Key</button>
                </div>
              </form>
            </motion.div>
          ) : (
            <motion.div 
              key="account-list"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="grid gap-8 sm:grid-cols-1 md:grid-cols-2"
            >
              {accounts.length === 0 ? (
                <div className="col-span-full py-32 flex flex-col items-center justify-center border-2 border-dashed border-[#141414]/20 rounded-[40px] bg-white/20">
                  <Key className="w-16 h-16 opacity-30 text-[#141414] mb-8" />
                  <h3 className="text-3xl font-bold font-serif italic mb-3">Public Hub is Empty</h3>
                  <p className="text-base opacity-50 max-w-sm text-center mb-10 mx-auto">
                    Global authentication keys managed by Admin.
                  </p>
                  {!isAdmin && (
                    <p className="text-[10px] font-mono uppercase tracking-widest opacity-30 italic">Administrator Access Required to Deploy Keys</p>
                  )}
                  {isAdmin && (
                    <button 
                      onClick={() => setIsAdding(true)}
                      className="bg-[#141414] text-white px-12 py-4 rounded-full font-bold shadow-lg hover:scale-105 transition-all"
                    >
                      Setup Global Hub
                    </button>
                  )}
                </div>
              ) : (
                accounts.map(account => (
                  <AccountCard 
                    key={account.id} 
                    account={account} 
                    currentTime={currentTime}
                    isAdmin={isAdmin}
                    onDelete={() => deleteAccount(account.id)}
                    onCopy={(code) => copyToClipboard(code, account.id)}
                    isCopied={copiedId === account.id}
                  />
                ))
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Footer Info */}
      <footer className="border-t border-[#141414]/10 p-12 bg-white/40">
        <div className="max-w-4xl mx-auto flex flex-col md:flex-row justify-between items-start gap-12 text-[#141414]">
          <div className="max-w-md">
            <div className="flex items-center gap-2 mb-4 opacity-40">
              <Shield className="w-4 h-4" />
              <h4 className="text-xs font-mono uppercase tracking-[0.2em] font-bold">Security Core</h4>
            </div>
            <p className="text-xs leading-relaxed opacity-50">
              This is a global authenticator hub. Anyone with this URL can view active TOTP codes. 
              Only verified administrators can modify the account database.
            </p>
          </div>
          
          <div className="flex flex-col items-end gap-6">
            {!currentUser ? (
              <button 
                onClick={handleLogin}
                className="flex items-center gap-2 bg-[#141414]/5 px-6 py-3 rounded-full text-xs font-bold hover:bg-[#141414]/10 transition-all border border-black/5"
              >
                <LogIn className="w-3.5 h-3.5" />
                ADMIN LOGIN
              </button>
            ) : (
              <div className="flex flex-col items-end gap-2">
                <div className="flex items-center gap-2 bg-[#141414] text-white px-4 py-2 rounded-full text-[10px] font-bold tracking-tight">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                  {currentUser.email === ADMIN_EMAIL ? 'ADMIN MODE' : 'RESTRICTED ACCESS'}
                </div>
                <button 
                  onClick={handleLogout}
                  className="flex items-center gap-2 text-[10px] font-bold opacity-30 hover:opacity-100 transition-opacity"
                >
                  <LogOut className="w-3 h-3" /> SIGN OUT
                </button>
              </div>
            )}
            
            <div className="flex gap-8 opacity-20">
              <div>
                <h5 className="text-[10px] font-bold uppercase mb-2 tracking-widest">Network</h5>
                <div className="text-[10px] font-mono">Firebase Cloud</div>
              </div>
              <div>
                <h5 className="text-[10px] font-bold uppercase mb-2 tracking-widest">Build</h5>
                <div className="text-[10px] font-mono flex items-center gap-2">V3.1.2 <Github className="w-2.5 h-2.5" /></div>
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

function AccountCard({ 
  account, 
  currentTime, 
  isAdmin,
  onDelete, 
  onCopy, 
  isCopied 
}: { 
  account: OTPAccount, 
  currentTime: number,
  isAdmin: boolean,
  onDelete: () => void,
  onCopy: (code: string) => void,
  isCopied: boolean
}) {
  const totp = new OTPAuth.TOTP({
    issuer: account.issuer,
    label: account.label,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: account.secret,
  });

  const code = totp.generate();
  const secondsRemaining = 30 - (Math.floor(currentTime / 1000) % 30);
  const progress = (secondsRemaining / 30) * 100;

  return (
    <motion.div 
      layout
      className="group bg-white border border-[#141414] rounded-[24px] p-8 relative overflow-hidden transition-all hover:translate-y-[-4px] hover:shadow-[12px_22px_44px_rgba(0,0,0,0.06)]"
    >
      <div className="flex justify-between items-start mb-8">
        <div>
          <span className="text-[9px] font-mono uppercase tracking-[0.3em] opacity-30 block mb-2 font-black">
            {account.issuer || 'Public Access'}
          </span>
          <h3 className="text-2xl font-bold tracking-tight text-[#141414] truncate max-w-[200px]">{account.label}</h3>
        </div>
        {isAdmin && (
          <button 
            onClick={onDelete}
            className="p-3 rounded-xl opacity-0 group-hover:opacity-20 hover:opacity-100 hover:bg-red-50 hover:text-red-600 transition-all"
            title="Delete Key"
          >
            <Trash2 className="w-5 h-5" />
          </button>
        )}
      </div>

      <div 
        className="relative group/code cursor-pointer mb-8"
        onClick={() => onCopy(code)}
      >
        <div className="absolute -inset-4 bg-[#141414]/5 rounded-2xl opacity-0 group-hover/code:opacity-100 transition-opacity" />
        <div className="relative flex items-center justify-between">
          <span className="text-4xl font-mono font-bold tracking-[0.15em] text-[#141414]">
            {code.slice(0, 3)}<span className="opacity-10 mx-1">|</span>{code.slice(3)}
          </span>
          <div className={`p-3 rounded-xl shadow-sm transition-all ${isCopied ? 'bg-green-500 text-white' : 'bg-white border border-[#141414]/5'}`}>
            {isCopied ? <Check className="w-5 h-5" /> : <Copy className="w-5 h-5 opacity-20" />}
          </div>
        </div>
      </div>

      {/* Progress Section */}
      <div className="space-y-3">
        <div className="relative h-1.5 bg-[#141414]/5 rounded-full overflow-hidden">
          <motion.div 
            className={`absolute inset-0 h-full ${secondsRemaining < 7 ? 'bg-orange-500' : 'bg-[#141414]'} transition-colors duration-500`}
            initial={false}
            animate={{ scaleX: progress / 100 }}
            style={{ originX: 0 }}
          />
        </div>
        <div className="flex justify-between items-center">
          <span className="text-[10px] font-mono uppercase tracking-widest opacity-20 font-bold">Rotation Window</span>
          <span className={`text-[12px] font-mono font-black ${secondsRemaining < 7 ? 'text-orange-500 animate-pulse' : 'opacity-40'}`}>
            {secondsRemaining}s
          </span>
        </div>
      </div>

      {isCopied && (
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="absolute inset-x-0 bottom-0 py-1.5 bg-green-500 text-white text-[10px] font-bold uppercase tracking-[0.2em] text-center"
        >
          Key Copied
        </motion.div>
      )}
    </motion.div>
  );
}

