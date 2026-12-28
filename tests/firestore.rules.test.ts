import fs from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const PROJECT_ID = 'milk-mitra-rules-test';
const RUN_RULES_TESTS = process.env.RUN_FIRESTORE_RULES_TESTS === 'true';

describe.skipIf(!RUN_RULES_TESTS)('Firestore Multi-Tenant Security Rules', () => {
  let testEnv: RulesTestEnvironment;

  beforeAll(async () => {
    const rules = fs.readFileSync(path.resolve(__dirname, '../firestore.rules'), 'utf8');
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        rules,
        host: '127.0.0.1',
        port: 8080,
      },
    });
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
  });

  afterAll(async () => {
    await testEnv.cleanup();
  });

  it('denies unauthenticated access to vendor and admin collections', async () => {
    const unauth = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(unauth, 'vendors', 'vendorA')));
    await assertFails(
      setDoc(doc(unauth, 'vendors', 'vendorA'), {
        ownerUid: 'vendorA',
        businessName: 'Test Dairy',
        ownerName: 'Test',
        mobileNumber: '9876543210',
        status: 'active',
      })
    );
    await assertFails(getDoc(doc(unauth, 'platformAdmins', 'admin1')));
  });

  it('enforces strict vendor data isolation between Vendor A and Vendor B', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'vendors', 'vendorA'), {
        ownerUid: 'vendorA',
        businessName: 'Dairy A',
        ownerName: 'Owner A',
        mobileNumber: '9876543210',
        status: 'active',
        createdAt: '2026-01-01T00:00:00Z',
      });
      await setDoc(doc(db, 'vendors', 'vendorB'), {
        ownerUid: 'vendorB',
        businessName: 'Dairy B',
        ownerName: 'Owner B',
        mobileNumber: '9876543211',
        status: 'active',
        createdAt: '2026-01-01T00:00:00Z',
      });
      await setDoc(doc(db, 'vendors/vendorB/customers/custB1'), {
        vendorId: 'vendorB',
        name: 'B Customer',
        mobileNumber: '9988776655',
        isActive: true,
        joiningDate: '2026-01-01',
      });
    });

    const dbA = testEnv.authenticatedContext('vendorA').firestore();

    // Vendor A can write own customer
    await assertSucceeds(
      setDoc(doc(dbA, 'vendors/vendorA/customers/custA1'), {
        vendorId: 'vendorA',
        name: 'A Customer',
        mobileNumber: '9123456789',
        isActive: true,
        joiningDate: '2026-01-01',
      })
    );

    // Vendor A cannot read or write Vendor B data
    await assertFails(getDoc(doc(dbA, 'vendors', 'vendorB')));
    await assertFails(getDoc(doc(dbA, 'vendors/vendorB/customers/custB1')));
    await assertFails(
      setDoc(doc(dbA, 'vendors/vendorB/customers/custB2'), {
        vendorId: 'vendorB',
        name: 'Hacked',
        mobileNumber: '9123456780',
        isActive: true,
        joiningDate: '2026-01-01',
      })
    );
  });

  it('prevents vendor privilege escalation and status tampering', async () => {
    const dbA = testEnv.authenticatedContext('vendorA').firestore();

    // Vendor cannot write platformAdmins
    await assertFails(
      setDoc(doc(dbA, 'platformAdmins', 'vendorA'), {
        email: 'a@test.com',
        active: true,
      })
    );

    // Vendor cannot create profile with admin flag or suspended status
    await assertFails(
      setDoc(doc(dbA, 'vendors', 'vendorA'), {
        ownerUid: 'vendorA',
        businessName: 'Dairy A',
        ownerName: 'Owner A',
        mobileNumber: '9876543210',
        status: 'active',
        isAdmin: true,
      })
    );

    // Valid vendor creation succeeds
    await assertSucceeds(
      setDoc(doc(dbA, 'vendors', 'vendorA'), {
        ownerUid: 'vendorA',
        businessName: 'Dairy A',
        ownerName: 'Owner A',
        mobileNumber: '9876543210',
        status: 'active',
        createdAt: '2026-01-01T00:00:00Z',
      })
    );

    // Vendor cannot suspend or reactivate themselves
    await assertFails(updateDoc(doc(dbA, 'vendors', 'vendorA'), { status: 'suspended' }));

    // Vendor can immediately write billingSettings, milkTypes, and customers once vendor doc exists
    await assertSucceeds(
      setDoc(doc(dbA, 'vendors/vendorA/billingSettings/default'), {
        vendorId: 'vendorA',
        cycleType: 'calendar_month',
        cycleStartDay: 1,
      })
    );
    await assertSucceeds(
      setDoc(doc(dbA, 'vendors/vendorA/milkTypes/cow'), {
        vendorId: 'vendorA',
        name: 'Cow Milk',
        defaultRatePaise: 6000,
        isActive: true,
      })
    );
    await assertSucceeds(
      setDoc(doc(dbA, 'vendors/vendorA/customers/c1'), {
        vendorId: 'vendorA',
        name: 'Rahul',
        mobileNumber: '9876543210',
        isActive: true,
        joiningDate: '2026-12-12',
      })
    );

    // Vendor A can publish a public bill share snapshot, and unauthenticated user can get it by token (but cannot list)
    await assertSucceeds(
      setDoc(doc(dbA, 'publicBills/tok12345'), {
        vendorId: 'vendorA',
        billId: '2026-12-01_2026-12-31__c1',
      })
    );
    const unauthDb = testEnv.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(unauthDb, 'publicBills/tok12345')));
  });

  it('blocks suspended vendors from writing business records and blocks negative payments', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'vendors', 'vendorActive'), {
        ownerUid: 'vendorActive',
        businessName: 'Active Dairy',
        ownerName: 'Active',
        mobileNumber: '9876543210',
        status: 'active',
        createdAt: '2026-01-01T00:00:00Z',
      });
      await setDoc(doc(db, 'vendors', 'vendorSusp'), {
        ownerUid: 'vendorSusp',
        businessName: 'Susp Dairy',
        ownerName: 'Susp',
        mobileNumber: '9876543211',
        status: 'suspended',
        createdAt: '2026-01-01T00:00:00Z',
      });
    });

    const dbSusp = testEnv.authenticatedContext('vendorSusp').firestore();
    await assertFails(
      setDoc(doc(dbSusp, 'vendors/vendorSusp/customers/c1'), {
        vendorId: 'vendorSusp',
        name: 'Blocked Customer',
        mobileNumber: '9876543212',
        isActive: true,
        joiningDate: '2026-01-01',
      })
    );

    const dbActive = testEnv.authenticatedContext('vendorActive').firestore();
    // Negative payment rejected
    await assertFails(
      setDoc(doc(dbActive, 'vendors/vendorActive/payments/p1'), {
        vendorId: 'vendorActive',
        customerId: 'c1',
        amountPaise: -500,
        paymentDate: '2026-12-10',
        method: 'upi',
      })
    );
    // Positive integer payment succeeds; another/suspended vendor cannot delete it, active owner can
    await assertSucceeds(
      setDoc(doc(dbActive, 'vendors/vendorActive/payments/p2'), {
        vendorId: 'vendorActive',
        customerId: 'c1',
        amountPaise: 50000,
        paymentDate: '2026-12-10',
        method: 'upi',
      })
    );
    await assertFails(deleteDoc(doc(dbSusp, 'vendors/vendorActive/payments/p2')));
    await assertSucceeds(deleteDoc(doc(dbActive, 'vendors/vendorActive/payments/p2')));
  });

  it('allows Super Admin to manage vendor status and platform audit logs', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'vendors', 'vendorA'), {
        ownerUid: 'vendorA',
        businessName: 'Dairy A',
        ownerName: 'Owner A',
        mobileNumber: '9876543210',
        status: 'active',
        createdAt: '2026-01-01T00:00:00Z',
      });
    });

    const adminDb = testEnv
      .authenticatedContext('superAdmin1', { platformAdmin: true })
      .firestore();

    await assertSucceeds(getDoc(doc(adminDb, 'vendors', 'vendorA')));
    await assertSucceeds(
      updateDoc(doc(adminDb, 'vendors', 'vendorA'), { status: 'suspended' })
    );
    await assertSucceeds(
      setDoc(doc(adminDb, 'platformAuditLogs', 'log1'), {
        actorUid: 'superAdmin1',
        action: 'vendor_suspended',
        summary: 'Suspended vendorA',
        createdAt: '2026-12-10T00:00:00Z',
      })
    );
  });
});
