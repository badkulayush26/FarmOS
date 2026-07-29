// Script to create the demo user in Supabase
// Run with: node scripts/create-demo-user.mjs

const SUPABASE_URL = 'https://qgtmmgmygglmbodqybeb.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFndG1tZ215Z2dsbWJvZHF5YmViIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ3NDA0MDEsImV4cCI6MjEwMDMxNjQwMX0.tkgF6X_oBws_GPelu44yGxX6A9aXXENRwP-fD-AeKYw';

async function createDemoUser() {
  console.log('📌 Creating demo user: owner@hukumsfarm.com');
  
  const response = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({
      email: 'owner@hukumsfarm.com',
      password: 'Hukum@Farm2026',
    }),
  });

  const data = await response.json();

  if (response.ok) {
    console.log('✅ User created successfully!');
    console.log('   User ID:', data.user?.id);
    console.log('   Email:', data.user?.email);
    
    if (data.user?.identities?.length === 0) {
      console.log('⚠️  User already exists (duplicate signup).');
      console.log('   Try logging in with: owner@hukumsfarm.com / Hukum@Farm2026');
    }
  } else {
    console.error('❌ Error:', data.error || data.msg || data.message || JSON.stringify(data));
    
    if (data.msg?.includes('already registered') || data.error?.includes('already registered')) {
      console.log('ℹ️  The user already exists. You can login directly.');
    }
  }
}

createDemoUser().catch(console.error);
