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
    getDynamicCode: code => getDocOrNull('redeem_codes', code),
    async listUsersBy(tab, limit) {
      try {
        const col = db.collection('users');
        const q = tab === 'chain'
          ? col.orderBy('globalBestChain', 'desc').orderBy('clearedCount', 'desc').orderBy('goldFrames', 'desc')
          : col.orderBy('clearedCount', 'desc').orderBy('goldFrames', 'desc').orderBy('globalBestChain', 'desc');
        const res = await q
          .field({
            _id: true,
            nickname: true,
            avatarUrl: true,
            clearedCount: true,
            goldFrames: true,
            globalBestChain: true
          })
          .limit(limit)
          .get();
        return Array.isArray(res && res.data) ? res.data : [];
      } catch (err) {
        const msg = String((err && (err.errMsg || err.message)) || '');
        if (/-502005|collection.*not exist/i.test(msg)) {
          await ensureCollection('users');
          return [];
        }
        throw err;
      }
    },
    async countBetterUsers(tab, me) {
      try {
        const _ = db.command;
        const col = db.collection('users');
        const cond = tab === 'chain'
          ? _.or([
              { globalBestChain: _.gt(me.globalBestChain) },
              { globalBestChain: _.eq(me.globalBestChain), clearedCount: _.gt(me.clearedCount) },
              { globalBestChain: _.eq(me.globalBestChain), clearedCount: _.eq(me.clearedCount), goldFrames: _.gt(me.goldFrames) }
            ])
          : _.or([
              { clearedCount: _.gt(me.clearedCount) },
              { clearedCount: _.eq(me.clearedCount), goldFrames: _.gt(me.goldFrames) },
              { clearedCount: _.eq(me.clearedCount), goldFrames: _.eq(me.goldFrames), globalBestChain: _.gt(me.globalBestChain) }
            ]);
        const res = await col.where(cond).count();
        return Number(res && res.total) || 0;
      } catch {
        return null;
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
      message: '服务繁忙，请稍后再试'
    };
  }
};
