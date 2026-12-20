import React from 'react';
import { AlertCircle, CheckSquare, ExternalLink, Terminal } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';

const ENV_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
];

export const FirebaseSetupScreen: React.FC = () => {
  return (
    <div className="min-h-screen bg-[#F6F8F6] flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-2xl bg-white border border-[#E2E8F0] p-6 sm:p-8 shadow-sm">
        <BrandLogo size="lg" showTagline />

        <div className="mt-6 rounded-2xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-semibold text-[#17231F]">
              Firebase Configuration Required
            </h2>
            <p className="mt-1 text-xs text-[#64748B] leading-relaxed">
              Milk Mitra has not been connected to a Firebase project yet. Add your Firebase Web App credentials to{' '}
              <code className="px-1.5 py-0.5 rounded bg-white text-[#17231F] font-mono">.env.local</code>{' '}
              (or enable the local Firebase Emulator Suite) to activate authentication and Firestore.
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#17231F] flex items-center gap-2">
            <CheckSquare className="w-4 h-4 text-[#087F5B]" />
            Setup Checklist
          </h3>
          <ol className="list-decimal list-inside space-y-2 text-xs text-[#64748B] leading-relaxed">
            <li>Create a Firebase project on the free Spark plan in Firebase Console.</li>
            <li>Enable <strong>Email/Password</strong> under Authentication → Sign-in method.</li>
            <li>Create a <strong>Cloud Firestore</strong> database and deploy <code className="font-mono text-[#17231F]">firestore.rules</code>.</li>
            <li>
              Go to <strong>Firebase Console → Project Settings → General → Your Apps → Milk Mitra Web → SDK Setup and Configuration → Config</strong>.
            </li>
            <li>
              Copy <code className="font-mono text-[#17231F]">.env.example</code> to{' '}
              <code className="font-mono text-[#17231F]">.env.local</code> and populate:
            </li>
          </ol>

          <div className="rounded-xl bg-[#17231F] text-slate-100 p-4 font-mono text-xs overflow-x-auto">
            <div className="flex items-center gap-2 text-emerald-400 mb-2">
              <Terminal className="w-3.5 h-3.5" />
              <span>.env.local</span>
            </div>
            {ENV_KEYS.map((key) => (
              <div key={key}>{key}=...</div>
            ))}
          </div>

          <p className="text-xs text-[#64748B]">
            See <code className="font-mono text-[#17231F]">docs/MILK_MITRA_TECHNICAL_SETUP.md</code> for step-by-step screenshots/instructions and emulator testing.
          </p>

          <a
            href="https://console.firebase.google.com/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#087F5B] hover:underline"
          >
            Open Firebase Console <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
};
