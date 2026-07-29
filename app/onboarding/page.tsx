'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

const roles = [
  {
    id: 'operator',
    title: 'Operator',
    icon: 'settings_input_component',
    desc: 'Direct field execution and resource management. Limited to assigned task blocks and real-time telemetry updates.',
    features: ['Field Operations', 'Basic Telemetry'],
  },
  {
    id: 'supervisor',
    title: 'Supervisor',
    icon: 'grid_view',
    desc: 'Team management and logistics coordination. Access to regional performance analytics and asset scheduling tools.',
    features: ['Team Scheduling', 'Asset Allocation'],
  },
  {
    id: 'administrator',
    title: 'Administrator',
    icon: 'shield',
    desc: 'Full system authority including API integrations, financial reporting, and global enterprise security protocols.',
    features: ['System Security', 'Financial Access'],
  },
  {
    id: 'observer',
    title: 'Observer',
    icon: 'visibility',
    desc: 'Read-only access for stakeholders or auditors. High-level dashboard views without operational control capabilities.',
    features: ['Audit Logs', 'KPI View'],
  },
];

export default function OnboardingPage() {
  const [selected, setSelected] = useState<string | null>(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const router = useRouter();

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      setMousePos({
        x: e.clientX / window.innerWidth,
        y: e.clientY / window.innerHeight,
      });
    };
    window.addEventListener('mousemove', handler);
    return () => window.removeEventListener('mousemove', handler);
  }, []);

  return (
    <div className="min-h-screen bg-farm-background text-farm-on-surface flex flex-col">
      {/* Top Navigation */}
      <header className="fixed top-0 w-full h-16 flex items-center px-margin z-50">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-farm-primary rounded flex items-center justify-center text-white font-bold">
            F
          </div>
          <span className="text-xl font-bold tracking-tight text-farm-on-surface">
            FarmOS
          </span>
        </div>
        <div className="ml-auto">
          <span className="text-xs text-farm-outline font-medium">STEP 02/04</span>
        </div>
      </header>

      <main className="min-h-screen pt-24 pb-xl px-margin flex flex-col items-center justify-center relative overflow-hidden">
        {/* Ambient Background */}
        <div
          className="absolute top-0 right-0 -translate-y-1/2 translate-x-1/4 w-[600px] h-[600px] bg-farm-primary/5 rounded-full blur-[100px]"
          style={{
            transform: `translate(${mousePos.x * 20}px, ${mousePos.y * 20 - 50}%) translateX(25%)`,
          }}
        />
        <div
          className="absolute bottom-0 left-0 translate-y-1/4 -translate-x-1/4 w-[500px] h-[500px] bg-farm-tertiary/5 rounded-full blur-[100px]"
          style={{
            transform: `translate(${-mousePos.x * 40}px, ${mousePos.y * 40 + 25}%) translateX(-25%)`,
          }}
        />

        <div className="max-w-6xl w-full z-10">
          <div className="text-center mb-xl">
            <h1 className="text-5xl font-bold text-farm-on-surface mb-sm tracking-tight">
              Define Your Workspace Identity
            </h1>
            <p className="text-base text-farm-on-surface-variant max-w-2xl mx-auto">
              Select the role that best aligns with your daily operations. This
              configuration dictates data visibility, administrative controls,
              and automation protocols.
            </p>
          </div>

          {/* Role Selection Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-lg">
            {roles.map((role) => (
              <div
                key={role.id}
                onClick={() => setSelected(role.id)}
                className={`role-card flex flex-col p-lg rounded-xl glass-panel cursor-pointer border transition-all group ${
                  selected === role.id
                    ? 'border-farm-primary bg-farm-primary/5 shadow-lg shadow-farm-primary/10'
                    : 'border-transparent hover:-translate-y-1'
                }`}
              >
                <div className="w-12 h-12 rounded-lg bg-farm-surface-container flex items-center justify-center mb-md group-hover:bg-farm-primary/10 transition-colors">
                  <span
                    className="material-symbols-outlined text-farm-primary"
                    style={{
                      fontVariationSettings:
                        selected === role.id
                          ? "'FILL' 1, 'wght' 400"
                          : "'FILL' 0, 'wght' 300",
                    }}
                  >
                    {role.icon}
                  </span>
                </div>
                <h3 className="text-xl font-semibold text-farm-on-surface mb-xs">
                  {role.title}
                </h3>
                <p className="text-sm text-farm-on-surface-variant mb-md flex-grow">
                  {role.desc}
                </p>
                <div className="pt-md border-t border-farm-outline-variant/30">
                  <ul className="space-y-2">
                    {role.features.map((f) => (
                      <li
                        key={f}
                        className="flex items-center gap-2 text-xs font-medium text-farm-outline"
                      >
                        <span className="material-symbols-outlined text-base">
                          check_circle
                        </span>
                        {f}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>

          {/* Footer Actions */}
          <div className="mt-xl flex items-center justify-between border-t border-farm-outline-variant/20 pt-lg">
            <button className="px-lg py-sm text-xs font-medium text-farm-on-surface-variant hover:bg-farm-surface-container transition-colors rounded-lg flex items-center gap-2">
              <span className="material-symbols-outlined text-lg">arrow_back</span>
              Previous Step
            </button>
            <div className="flex items-center gap-md">
              <span
                className={`text-xs font-medium italic transition-opacity ${
                  selected ? 'opacity-0' : 'text-farm-outline opacity-100'
                }`}
              >
                Selection required to proceed
              </span>
              <button
                disabled={!selected}
                onClick={() => router.push('/')}
                className={`px-xl py-md text-xs font-medium rounded-lg transition-all ${
                  selected
                    ? 'bg-farm-primary text-white hover:bg-farm-primary-container shadow-lg shadow-farm-primary/20 active:scale-95'
                    : 'bg-farm-outline-variant text-white opacity-50 cursor-not-allowed'
                }`}
              >
                Initialize Profile
              </button>
            </div>
          </div>
        </div>

        {/* Visual Context Image */}
        <div className="absolute bottom-[-10%] right-[-5%] w-1/3 opacity-20 pointer-events-none">
          <img
            className="w-full object-contain"
            src="https://lh3.googleusercontent.com/aida-public/AB6AXuBm5fhu1fwemNe_Blq2_2mcHZqxAHu3Bdf4OrJMaeyIay7ZwjbHQzv7P5XkgHyzQxjzY-sQAefsPJf7L2VP5yg8AwnvkU8XpNNWOI7MaFrfit3ZmDQ75jceF63dmYIpVonmffQBBXluzIzhcw1eWs6_4Tn_mK_qijYntEa6kaCz4jwpTf0IoYvtyYCcGB-NH5FHB-QSWSZfcfrwyo47DrKyfMS54iR9dNmLvuEW8TvLm_ozEynCmP-r"
            alt="Abstract agricultural terrain"
          />
        </div>
      </main>
    </div>
  );
}
