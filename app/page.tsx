'use client';

import { useState, useEffect } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { supabase, type Task, type ActivityItem, type Alert } from '@/lib/supabase';
import { dashboardMetrics, farmProfile } from '@/lib/farmos-data';

const kpiCards = dashboardMetrics.map((metric) => ({
  ...metric,
  iconColor: metric.label === 'Machinery' ? 'text-farm-secondary' : 'text-farm-primary',
}));

const yieldData = [
  { day: 'Mon', actual: 128, forecast: 160 },
  { day: 'Tue', actual: 192, forecast: 176 },
  { day: 'Wed', actual: 160, forecast: 144 },
  { day: 'Thu', actual: 128, forecast: 192 },
  { day: 'Fri', actual: 224, forecast: 208 },
  { day: 'Sat', actual: 144, forecast: 160 },
];

const surveillanceImages = [
  {
    src: 'https://lh3.googleusercontent.com/aida-public/AB6AXuAhIJ9nqbP7cStMHKw3bHMpTfNt3upuf4qi-d1BlP7xoxEeqhBlHGEqR1pD_uYR6pgoD7fZWi6eIvoV2xwBjLvFk8x_9L0OBCZd2VbluoiMIR9wtovZHycowu3xvaNMtD7IqoXsev64O29jvd1tcacO7wFuoEY-Wjq51fLpJRQ7mEWReeCbuaLEniYpWNATeJ-BEU2K5YrTh_jhrfkcVnlPJ_k3GKS-nZn3OogZUkUJe04zBCU9yXa7',
    label: 'SECTOR 12A • 08:22 AM',
  },
  {
    src: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCicO5nEJNuUX0Y1NcwoFKfK-5v8zyG5AvOOAMltITSCbDzDyOy84G6l8CkjO9azMfF7TsW90x-vwlvsg75s8OxcUydvehWSjQwu5miHYNiqKrMMaikGK8KR-aYPHr8g9Vx9O4ww5xJHbziHFiT3VtiWgJmKSSKaEXi5lQiklNKlbmvCEAu6JIe7wsWMpoL3kaH16N27defujfyiF80zlMll34yeiI2oiMPEohIDEsZ53BkC8iaePnJ',
    label: 'SECTOR 4 • 09:15 AM',
  },
];

const statusBadgeMap: Record<string, string> = {
  in_progress: 'bg-orange-100 text-orange-700',
  pending: 'bg-farm-surface-container text-farm-on-surface-variant',
  completed: '',
};

const statusLabelMap: Record<string, string> = {
  in_progress: 'In Progress',
  pending: 'Pending',
  completed: 'Completed',
};

const dotColorMap: Record<string, string> = {
  primary: 'border-farm-primary',
  outline: 'border-farm-outline',
  error: 'border-farm-error',
};

const dotFillMap: Record<string, string> = {
  primary: 'bg-farm-primary',
  outline: 'bg-farm-outline',
  error: 'bg-farm-error',
};

export default function DashboardPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNotification, setShowNotification] = useState(true);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const fetchData = async () => {
      const [taskRes, activityRes, alertRes] = await Promise.all([
        supabase.from('tasks').select('*').order('sort_order'),
        supabase.from('activity_items').select('*').order('sort_order'),
        supabase.from('alerts').select('*').order('sort_order'),
      ]);
      if (taskRes.data) setTasks(taskRes.data);
      if (activityRes.data) setActivity(activityRes.data);
      if (alertRes.data) setAlerts(alertRes.data);
      setLoading(false);
    };
    fetchData();
  }, []);

  const pendingTasks = tasks.filter((t) => t.status !== 'completed').length;
  const doneTasks = tasks.filter((t) => t.status === 'completed').length;

  return (
    <AppShell searchPlaceholder="Search operations, fields, machinery, or worker...">
      <main className="p-gutter max-w-[1600px] mx-auto min-h-screen w-full">
        {/* Header & Greetings */}
        <div className="flex flex-col md:flex-row justify-between items-end mb-xl animate-slide-up">
          <div>
            <p className="text-xs font-bold text-farm-primary uppercase tracking-widest mb-xs">
              Today at {farmProfile.farmName}
            </p>
            <h2 className="text-4xl font-bold text-farm-on-surface tracking-tight">
              Farm Operations Hub
            </h2>
            <p className="text-sm text-farm-on-surface-variant mt-2">
              {farmProfile.location} • {farmProfile.currentSeason} • Current crop: {farmProfile.currentCrop}
            </p>
          </div>
          <div className="flex gap-sm mt-md md:mt-0">
            <button className="flex items-center gap-2 bg-white border border-farm-outline-variant hover:bg-farm-surface-container-low px-lg py-md rounded-lg text-xs font-bold transition-all">
              <span className="material-symbols-outlined text-[20px]">calendar_today</span>
              Schedule View
            </button>
            <button className="flex items-center gap-2 bg-farm-primary text-white hover:bg-farm-primary-container px-lg py-md rounded-lg text-xs font-bold shadow-sm transition-all">
              <span className="material-symbols-outlined text-[20px]">add</span>
              New Activity
            </button>
          </div>
        </div>

        {/* 1. Top KPIs */}
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-md mb-xl">
          {kpiCards.map((kpi, i) => (
            <div
              key={kpi.label}
              className="bg-white p-lg rounded-xl border border-farm-outline-variant/30 flex flex-col transition-all hover:shadow-md animate-slide-up"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <span className="text-xs text-farm-outline uppercase tracking-wider mb-sm font-medium">
                {kpi.label}
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-[28px] font-bold text-farm-on-surface">{kpi.value}</span>
                {kpi.unit && <span className="text-farm-outline text-sm">{kpi.unit}</span>}
              </div>
              {kpi.progress !== undefined && (
                <div className="mt-md w-full bg-farm-surface-container rounded-full h-1.5 overflow-hidden">
                  <div className="bg-farm-primary h-full transition-all duration-700" style={{ width: `${kpi.progress}%` }} />
                </div>
              )}
              {kpi.footer && (
                <div className="mt-md text-[12px] flex items-center gap-1 font-bold" style={{ color: kpi.iconColor }}>
                  <span className="material-symbols-outlined text-[16px]">{kpi.icon}</span>
                  {kpi.footer}
                </div>
              )}
              {kpi.avatars && (
                <div className="mt-md flex -space-x-2">
                  <div className="w-6 h-6 rounded-full border-2 border-white bg-slate-200" />
                  <div className="w-6 h-6 rounded-full border-2 border-white bg-slate-300" />
                  <div className="w-6 h-6 rounded-full border-2 border-white bg-slate-400" />
                  <div className="w-6 h-6 rounded-full border-2 border-white bg-farm-primary text-[10px] text-white flex items-center justify-center font-bold">
                    +2
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Main Bento Grid */}
        <div className="grid grid-cols-12 gap-lg">
          {/* 2. Today's Planner & Activities (7 Columns) */}
          <div className="col-span-12 lg:col-span-7 flex flex-col gap-lg">
            {/* Planner */}
            <div className="bg-white rounded-xl border border-farm-outline-variant/30 overflow-hidden">
              <div className="px-lg py-md border-b border-farm-outline-variant/20 flex justify-between items-center bg-farm-surface-container-low/30">
                <h3 className="text-xl font-semibold text-farm-on-surface">Planner</h3>
                <div className="flex gap-md">
                  <div className="text-right">
                    <span className="text-xs text-farm-outline uppercase">Pending</span>
                    <p className="font-bold text-farm-on-surface">{pendingTasks} Tasks</p>
                  </div>
                  <div className="w-px h-8 bg-farm-outline-variant/30" />
                  <div className="text-right">
                    <span className="text-xs text-farm-outline uppercase">Done</span>
                    <p className="font-bold text-farm-primary">{doneTasks} Tasks</p>
                  </div>
                </div>
              </div>
              <div className="p-lg">
                {loading ? (
                  <div className="space-y-md">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <div key={i} className="flex items-center gap-md p-md rounded-lg animate-pulse">
                        <div className="w-10 h-10 rounded-lg bg-farm-surface-container" />
                        <div className="flex-1 space-y-2">
                          <div className="h-4 bg-farm-surface-container rounded w-1/2" />
                          <div className="h-3 bg-farm-surface-container rounded w-1/3" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-md">
                    {tasks.map((task) => (
                      <div
                        key={task.id}
                        className="group flex items-center gap-md p-md rounded-lg hover:bg-farm-surface-container-low transition-all cursor-pointer"
                      >
                        <div className={`w-10 h-10 rounded-lg ${task.icon_bg} ${task.icon_text} flex items-center justify-center`}>
                          <span className="material-symbols-outlined">{task.icon}</span>
                        </div>
                        <div className="flex-1">
                          <h4 className={`text-sm font-bold text-farm-on-surface ${task.status === 'completed' ? 'text-slate-400 line-through' : ''}`}>
                            {task.title}
                          </h4>
                          <p className="text-[12px] text-farm-outline">
                            {task.status === 'completed' && task.completed_at
                              ? task.completed_at
                              : `Scheduled: ${task.scheduled_time} • ${task.operator}`}
                          </p>
                        </div>
                        <div className="flex items-center gap-sm">
                          {task.status === 'completed' ? (
                            <span className="material-symbols-outlined text-farm-primary" style={{ fontVariationSettings: "'FILL' 1" }}>
                              check_circle
                            </span>
                          ) : (
                            <>
                              <span className={`px-sm py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${statusBadgeMap[task.status]}`}>
                                {statusLabelMap[task.status]}
                              </span>
                              <button className="text-farm-outline hover:text-farm-primary transition-colors">
                                <span className="material-symbols-outlined">more_vert</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <button className="w-full mt-lg py-md text-center text-farm-primary text-xs font-bold border-t border-farm-outline-variant/10 hover:text-farm-primary-container transition-colors">
                  View All Operations
                </button>
              </div>
            </div>

            {/* Recent Activity Feed */}
            <div className="bg-white rounded-xl border border-farm-outline-variant/30 p-lg">
              <h3 className="text-xs text-farm-outline uppercase tracking-wider mb-lg font-medium">
                Recent Operational Updates
              </h3>
              {loading ? (
                <div className="space-y-lg">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="flex items-center gap-md animate-pulse">
                      <div className="w-6 h-6 rounded-full bg-farm-surface-container" />
                      <div className="flex-1 space-y-2">
                        <div className="h-4 bg-farm-surface-container rounded w-2/3" />
                        <div className="h-3 bg-farm-surface-container rounded w-1/4" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-lg relative before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-px before:bg-farm-outline-variant/30">
                  {activity.map((item) => (
                    <div key={item.id} className="relative pl-lg">
                      <div className={`absolute left-0 top-1 w-6 h-6 rounded-full bg-white border-2 ${dotColorMap[item.dot_type]} flex items-center justify-center`}>
                        <div className={`w-2 h-2 rounded-full ${dotFillMap[item.dot_type]}`} />
                      </div>
                      <p className="text-sm text-farm-on-surface">
                        {item.message} <strong>{item.message_bold}</strong>
                      </p>
                      <span className="text-[11px] text-farm-outline">{item.timestamp_label}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 3. Operational Status (5 Columns) */}
          <div className="col-span-12 lg:col-span-5 flex flex-col gap-lg">
            {/* Weather Context */}
            <div className="bg-gradient-to-br from-farm-primary to-farm-primary-container p-lg rounded-xl text-white shadow-lg overflow-hidden relative">
              <div className="absolute -right-4 -top-4 w-32 h-32 bg-white/10 rounded-full blur-3xl" />
              <div className="flex justify-between items-start relative z-10">
                <div>
                  <p className="text-xs font-bold opacity-80 uppercase tracking-widest">
                    Current Weather
                  </p>
                  <h4 className="text-[40px] font-bold leading-none mt-xs">28&deg;C</h4>
                  <p className="text-sm opacity-90">Clear Skies • NW 12km/h</p>
                </div>
                <span className="material-symbols-outlined text-[64px] opacity-20" style={{ fontVariationSettings: "'FILL' 1" }}>
                  wb_sunny
                </span>
              </div>
              <div className="mt-lg p-md bg-white/10 rounded-lg backdrop-blur-sm border border-white/10 flex items-center gap-md">
                <span className="material-symbols-outlined text-white">rainy</span>
                <div>
                  <p className="text-xs font-bold">Rain Expected @ 4:00 PM</p>
                  <p className="text-[12px] opacity-80">Recommendation: Accelerate Sector 4 Harvesting</p>
                </div>
              </div>
            </div>

            {/* Inventory & Maintenance Alerts */}
            <div className="bg-white rounded-xl border border-farm-outline-variant/30 p-lg">
              <h3 className="text-xs text-farm-outline uppercase tracking-wider mb-lg font-medium">
                Critical Status Alerts
              </h3>
              {loading ? (
                <div className="space-y-md">
                  {Array.from({ length: 2 }).map((_, i) => (
                    <div key={i} className="p-md rounded-lg bg-farm-surface-container-low animate-pulse h-20" />
                  ))}
                </div>
              ) : (
                <div className="space-y-md">
                  {alerts.map((alert) => (
                    <div
                      key={alert.id}
                      className={`p-md rounded-lg flex items-start gap-md ${
                        alert.type === 'alert'
                          ? 'bg-farm-error-container/40 border border-farm-error/10'
                          : 'bg-farm-surface-container-low border border-farm-outline-variant/20'
                      }`}
                    >
                      <span className={`material-symbols-outlined ${alert.icon_color} mt-0.5`}>
                        {alert.icon}
                      </span>
                      <div className="flex-1">
                        <h4 className={`text-xs font-bold ${alert.type === 'alert' ? 'text-farm-on-error-container' : 'text-farm-on-surface'}`}>
                          {alert.title}
                        </h4>
                        <p className={`text-[12px] ${alert.type === 'alert' ? 'text-farm-on-error-container/70' : 'text-farm-outline'}`}>
                          {alert.description}
                        </p>
                        {alert.action_label && (
                          <div className="mt-sm flex justify-between items-center">
                            <span
                              className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded ${
                                alert.action_style === 'error'
                                  ? 'text-farm-error hover:underline cursor-pointer'
                                  : 'text-farm-on-secondary-fixed-variant bg-farm-secondary-fixed'
                              }`}
                            >
                              {alert.action_label}
                            </span>
                            {alert.extra_note && (
                              <span className="text-[11px] text-farm-outline italic">{alert.extra_note}</span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}

                  {/* Resources Grid */}
                  <div className="grid grid-cols-2 gap-md pt-sm">
                    <div className="p-md bg-farm-surface-container rounded-lg">
                      <p className="text-[10px] text-farm-outline uppercase font-bold mb-xs">Diesel Status</p>
                      <div className="flex items-end gap-1">
                        <span className="text-xl font-bold">65%</span>
                        <span className="text-[10px] text-farm-outline mb-1">CAP</span>
                      </div>
                      <div className="mt-sm h-1 bg-white/50 rounded-full overflow-hidden">
                        <div className="bg-farm-secondary h-full w-[65%]" />
                      </div>
                    </div>
                    <div className="p-md bg-farm-surface-container rounded-lg">
                      <p className="text-[10px] text-farm-outline uppercase font-bold mb-xs">Machine Idle</p>
                      <div className="flex items-end gap-1">
                        <span className="text-xl font-bold">4 / 22</span>
                      </div>
                      <p className="text-[10px] text-farm-primary font-bold mt-sm">18 in operation</p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Quick Actions */}
            <div className="grid grid-cols-3 gap-sm">
              {[
                { icon: 'assignment_add', label: 'New Task' },
                { icon: 'local_shipping', label: 'Order Fuel' },
                { icon: 'person_add', label: 'Assign' },
              ].map((action) => (
                <button
                  key={action.label}
                  className="flex flex-col items-center justify-center gap-sm aspect-square bg-white border border-farm-outline-variant/30 rounded-xl hover:border-farm-primary hover:text-farm-primary transition-all active:scale-95"
                >
                  <span className="material-symbols-outlined text-[24px]">{action.icon}</span>
                  <span className="text-[11px] font-bold">{action.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 4. Performance Charts (8 Columns) */}
          <div className="col-span-12 lg:col-span-8 bg-white rounded-xl border border-farm-outline-variant/30 p-lg">
            <div className="flex justify-between items-center mb-xl">
              <div>
                <h3 className="text-xl font-semibold text-farm-on-surface">Yield Performance</h3>
                <p className="text-sm text-farm-outline">Weekly yield forecast vs actual units</p>
              </div>
              <div className="flex gap-md items-center">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-farm-primary" />
                  <span className="text-[12px] font-bold">Actual</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-farm-tertiary/40" />
                  <span className="text-[12px] font-bold">Forecast</span>
                </div>
              </div>
            </div>
            <div className="h-64 flex items-end justify-between gap-4 px-2">
              {yieldData.map((d) => {
                const maxVal = 240;
                const actualH = (d.actual / maxVal) * 100;
                const forecastH = (d.forecast / maxVal) * 100;
                return (
                  <div key={d.day} className="flex-1 flex flex-col items-center gap-2 group">
                    <div className="relative w-full flex items-end justify-center gap-1">
                      <div
                        className="w-4 bg-farm-tertiary/10 rounded-t transition-all"
                        style={{ height: `${forecastH}%` }}
                      />
                      <div
                        className="w-4 bg-farm-primary rounded-t transition-all duration-500 group-hover:brightness-110"
                        style={{ height: `${actualH}%` }}
                      />
                    </div>
                    <span className="text-[11px] text-farm-outline font-bold uppercase">{d.day}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 5. Recent Photos (4 Columns) */}
          <div className="col-span-12 lg:col-span-4 flex flex-col gap-md">
            <div className="bg-white rounded-xl border border-farm-outline-variant/30 p-lg h-full flex flex-col">
              <h3 className="text-xs text-farm-outline uppercase tracking-wider mb-lg font-medium">
                Field Surveillance
              </h3>
              <div className="grid grid-cols-2 gap-sm flex-1">
                {surveillanceImages.map((img) => (
                  <div key={img.label} className="rounded-lg overflow-hidden group relative h-32 lg:h-auto">
                    <img
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      src={img.src}
                      alt={img.label}
                    />
                    <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/60 to-transparent">
                      <span className="text-[10px] text-white font-bold">{img.label}</span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-md flex justify-between items-center text-[12px] text-farm-primary font-bold">
                <span>All 24 Cameras Live</span>
                <span className="flex h-2 w-2 rounded-full bg-farm-primary animate-pulse" />
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Contextual Floating Notification */}
      {mounted && showNotification && (
        <div className="fixed bottom-lg right-lg max-w-sm w-full z-50 animate-slide-up">
          <div className="glass-card border border-farm-primary/20 p-md rounded-xl shadow-2xl flex gap-md items-center">
            <div className="w-10 h-10 rounded-full bg-farm-primary/20 flex items-center justify-center text-farm-primary shrink-0">
              <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>
                sensors
              </span>
            </div>
            <div className="flex-1">
              <p className="text-xs font-bold text-farm-on-surface">Soil Moisture Alert</p>
              <p className="text-[12px] text-farm-on-surface-variant">
                Sector 12 dropped below 18%. Irrigation triggered.
              </p>
            </div>
            <button
              className="text-farm-outline hover:text-farm-on-surface p-1 transition-colors"
              onClick={() => setShowNotification(false)}
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        </div>
      )}
    </AppShell>
  );
}
