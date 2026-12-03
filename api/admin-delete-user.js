const { createRedisClient } = require("./_lib/redis");
const { getLeaderboard, deleteUser } = require("./_lib/store");
const { isCorrectAdminCredentials } = require("./_lib/adminAuth");
const { normalizeNickname } = require("./_lib/nickname");

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method Not Allowed" });
    return;
  }

  const body = req.body ?? {};

  if (!isCorrectAdminCredentials(body.id, body.password)) {
    res.status(401).json({ error: "invalid credentials" });
    return;
  }

  const targetId = normalizeNickname(body.targetId);
  if (targetId === null) {
    res.status(400).json({ error: "invalid targetId" });
    return;
  }

  const client = createRedisClient();
  await deleteUser(client, targetId);
  const board = await getLeaderboard(client);

  res.status(200).json(board);
};
