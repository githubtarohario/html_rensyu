const LEADERBOARD_KEY = "leaderboard";

function userSolvedKey(nickname) {
  return `user:${nickname}:solved`;
}

function userMetaKey(nickname) {
  return `user:${nickname}:meta`;
}

function userPasswordKey(id) {
  return `user:${id}:passwordHash`;
}

function userNameKey(id) {
  return `user:${id}:name`;
}

// 問題に正解したことを記録する。同じ問題への再正解は得点を増やさない（冪等）。
async function recordCorrectAnswer(client, nickname, problemId) {
  const added = await client.sadd(userSolvedKey(nickname), problemId);
  const newlyCorrect = added === 1;
  const score = await client.scard(userSolvedKey(nickname));
  await client.zaddScore(LEADERBOARD_KEY, score, nickname);
  await client.hsetUpdatedAt(userMetaKey(nickname), Date.now());
  return { score, newlyCorrect };
}

// 指定ニックネームの得点と正解済み問題一覧を取得する。
async function getUserInfo(client, nickname) {
  const solvedProblems = await client.smembers(userSolvedKey(nickname));
  return { nickname, score: solvedProblems.length, solvedProblems };
}

// ランキングをスコア降順、同点はニックネーム昇順（アルファベット順）で返す。
// Redis側の順序に依存せず、JS側で明示的にソートする。
// 表示名（name）が登録されていればそれを、なければニックネーム（ID）をnameとして返す。
async function getLeaderboard(client) {
  const entries = await client.zrangeDesc(LEADERBOARD_KEY);
  const withNames = await Promise.all(
    entries.map(async ({ member, score }) => ({
      nickname: member,
      score,
      name: (await getName(client, member)) ?? member,
    }))
  );
  return withNames.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.nickname < b.nickname ? -1 : a.nickname > b.nickname ? 1 : 0;
  });
}

// 指定IDに保存されているパスワードハッシュを取得する。未登録なら null を返す。
async function getPasswordHash(client, id) {
  return client.get(userPasswordKey(id));
}

// 指定IDのパスワードハッシュを保存する。
async function setPasswordHash(client, id, hash) {
  await client.set(userPasswordKey(id), hash);
}

// 指定IDにパスワードハッシュがまだ存在しない場合のみ保存する（SET NXによる原子的操作）。
// 新規登録時に同じIDへの同時リクエストが競合しても、先着の1件だけが登録に成功するようにする。
// 戻り値は実際に保存できたかどうか（既に存在していた場合はfalseで、何も変更しない）。
async function setPasswordHashIfAbsent(client, id, hash) {
  const result = await client.set(userPasswordKey(id), hash, { nx: true });
  return result !== null;
}

// 指定IDの表示名を取得する。未登録なら null を返す。
async function getName(client, id) {
  return client.get(userNameKey(id));
}

// 指定IDの表示名を保存する。
async function setName(client, id, name) {
  await client.set(userNameKey(id), name);
}

// 指定IDに関するデータ（得点・メタ情報・パスワード・表示名）とランキング上の
// エントリを全て削除する。管理画面からのユーザー削除で使う。
async function deleteUser(client, id) {
  await client.del(userSolvedKey(id));
  await client.del(userMetaKey(id));
  await client.del(userPasswordKey(id));
  await client.del(userNameKey(id));
  await client.zrem(LEADERBOARD_KEY, id);
}

module.exports = {
  LEADERBOARD_KEY,
  userSolvedKey,
  userMetaKey,
  userPasswordKey,
  userNameKey,
  recordCorrectAnswer,
  getUserInfo,
  getLeaderboard,
  getPasswordHash,
  setPasswordHash,
  setPasswordHashIfAbsent,
  getName,
  setName,
  deleteUser,
};
