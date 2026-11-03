import { PROJECTS } from '../src/data/projects';
import { LOGS } from '../src/data/logs';
import { SOCIAL_CONTACTS } from '../src/data/social';

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ Assertion failed: ${message}`);
    process.exit(1);
  }
}

console.log('🧪 Running data integrity verification...');

// 1. Verify Projects
assert(PROJECTS.length >= 4, 'Must have at least 4 showcase projects');
for (const p of PROJECTS) {
  assert(Boolean(p.id && p.name && p.description && p.tech), `Project ${p.id} has missing required fields`);
  assert(['LIVE', 'ACTIVE', 'RELEASE', 'BETA'].includes(p.status), `Invalid status ${p.status} in project ${p.id}`);
}
console.log(`✅ Projects data verified: ${PROJECTS.length} items.`);

// 2. Verify Logs
assert(LOGS.length >= 3, 'Must have at least 3 log items');
for (const l of LOGS) {
  assert(Boolean(l.id && l.tag && l.title && l.date), `Log ${l.id} has missing fields`);
}
console.log(`✅ Logs data verified: ${LOGS.length} items.`);

// 3. Verify Social Contacts
assert(SOCIAL_CONTACTS.length === 3, 'Must have exactly 3 social contacts');
const github = SOCIAL_CONTACTS.find(s => s.id === 'github');
const facebook = SOCIAL_CONTACTS.find(s => s.id === 'facebook');
const email = SOCIAL_CONTACTS.find(s => s.id === 'email');

assert(github?.url === 'https://github.com/buikhanh0411', 'GitHub URL must match user specification');
assert(facebook?.url === 'https://web.facebook.com/buikhanh0411?locale=vi_VN', 'Facebook URL must match user specification');
assert(email?.url === 'mailto:khanhdacodau2007@gmail.com', 'Email URL must match user specification');

console.log('✅ Social contacts verified with user credentials.');
console.log('🎉 All data integrity checks passed!');
