'use strict';

const cloud = require('wx-server-sdk');
const { handleGameApi } = require('./core');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

async function ensureCollection(name) {
  try {
    await db.createCollection(name);
  } catch {
    // Collection already exists or lacks DDL permission; normal runtime proceeds
  }
}

async function getDocOrNull(collectionName, id) {
  try {
    const res = await db.collection(collectionName).doc(id).get();
    return res && res.data ? res.data : null;
  } catch (err) {
    const msg = String((err && (err.errMsg || err.message)) || '');
    if (/not exist|cannot find|does not exist|-502005/i.test(msg)) {
      if (/-502005|collection.*not exist/i.test(msg)) {
        await ensureCollection(collectionName);
      }
      return null;
    }
    throw err;
  }
}

async function putDoc(collectionName, id, doc) {
  const payload = { ...doc };
  delete payload._id;
  try {
    await db.collection(collectionName).doc(id).set({ data: payload });
  } catch (err) {
    const msg = String((err && (err.errMsg || err.message)) || '');
    if (/-502005|collection.*not exist/i.test(msg)) {
      await ensureCollection(collectionName);
      await db.collection(collectionName).doc(id).set({ data: payload });
      return;
    }
    throw err;
  }
}

exports.main = async (event) => {
  const wxContext = cloud.getWXContext();
  const store = {
    openid: wxContext.OPENID || '',
    nowMs: Date.now(),
    getUser: id => getDocOrNull('users', id),
    putUser: (id, doc) => putDoc('users', id, doc),
    getInvite: id => getDocOrNull('invites', id),
    putInvite: (id, doc) => putDoc('invites', id, doc),
    getDynamicCode: code => getDocOrNull('redeem_codes', code),
    async listUsersBy(tab, limit) {
      try {
        const col = db.collection('users');
        const q = tab === 'chain'
          ? col.orderBy('globalBestChain', 'desc').orderBy('clearedCount', 'desc').orderBy('goldFrames', 'desc')
          : col.orderBy('clearedCount', 'desc').orderBy('goldFrames', 'desc').orderBy('globalBestChain', 'desc');
        const res = await q.limit(limit).get();
        return Array.isArray(res && res.data) ? res.data : [];
      } catch (err) {
        const msg = String((err && (err.errMsg || err.message)) || '');
        if (/-502005|collection.*not exist/i.test(msg)) {
          await ensureCollection('users');
          return [];
        }
        throw err;
      }
    }
  };

  try {
    return await handleGameApi(store, event || {});
  } catch (err) {
    console.error('[gameApi error]', err);
    return {
      ok: false,
      error: 'SERVER_ERROR',
      message: String((err && err.message) || err)
    };
  }
};
