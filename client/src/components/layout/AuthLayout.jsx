import React from 'react';
import { Outlet } from 'react-router-dom';
import { Boxes } from 'lucide-react';

export function AuthLayout() {
  return (
    <div className="min-h-screen w-full flex bg-slate-950 text-slate-100">
      {/* Left Decorative Branding Section */}
      <div className="hidden lg:flex lg:w-1/2 relative bg-gradient-to-br from-slate-900 via-blue-950 to-slate-950 p-12 flex-col justify-between overflow-hidden border-r border-slate-800">
        <div className="absolute -top-24 -left-24 w-96 h-96 bg-blue-600/20 rounded-full blur-3xl" />
        <div className="absolute -bottom-24 -right-24 w-96 h-96 bg-emerald-600/10 rounded-full blur-3xl" />

        {/* Brand Header */}
        <div className="relative z-10 flex items-center space-x-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-600 text-white font-bold shadow-lg shadow-blue-600/30">
            <Boxes className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">InventIQ</h1>
            <p className="text-xs text-blue-400 font-medium tracking-wider uppercase">Smart Inventory Engine</p>
          </div>
        </div>

        {/* Hero Visual Description */}
        <div className="relative z-10 space-y-6 max-w-lg">
          <h2 className="text-4xl font-extrabold text-white leading-tight">
            Streamline Stock, Sales, & Financial Analytics
          </h2>
          <p className="text-slate-400 text-base leading-relaxed">
            Internal operations control panel designed for small businesses to record sales, track stock levels in real-time, and analyze profit trends effortlessly.
          </p>

          <div className="grid grid-cols-3 gap-4 pt-4">
            <div className="bg-slate-900/60 backdrop-blur border border-slate-800 p-4 rounded-xl">
              <span className="text-2xl font-bold text-white">Real-Time</span>
              <p className="text-xs text-slate-400 mt-1">Stock Updates</p>
            </div>
            <div className="bg-slate-900/60 backdrop-blur border border-slate-800 p-4 rounded-xl">
              <span className="text-2xl font-bold text-emerald-400">Staff POS</span>
              <p className="text-xs text-slate-400 mt-1">Sales Recording</p>
            </div>
            <div className="bg-slate-900/60 backdrop-blur border border-slate-800 p-4 rounded-xl">
              <span className="text-2xl font-bold text-blue-400">Analytics</span>
              <p className="text-xs text-slate-400 mt-1">Executive Dashboard</p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="relative z-10 text-xs text-slate-500">
          © 2026 InventIQ Inc. All rights reserved. Secure internal access only.
        </div>
      </div>

      {/* Right Form Container */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-6 bg-slate-900/50 backdrop-blur-md">
        <div className="w-full max-w-md">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
