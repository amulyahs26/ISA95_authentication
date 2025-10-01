const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

// ===== Initial shopfloor states =====
let shopfloors = {
  shopfloor1: { active: false, lastActive: null },
  shopfloor2: { active: false, lastActive: null },
  shopfloor3: { active: false, lastActive: null },
  shopfloor4: { active: false, lastActive: null },
  shopfloor5: { active: false, lastActive: null }
};

// ===== Heartbeat endpoint =====
app.post("/heartbeat", (req, res) => {
  let { shopfloor, shopfloorId } = req.body;

  shopfloor = (shopfloor || shopfloorId || "").toLowerCase();

  if (!shopfloor || !shopfloors[shopfloor]) {
    return res.status(400).json({ error: "Invalid shopfloor name" });
  }

  shopfloors[shopfloor] = {
    active: true,
    lastActive: new Date().toISOString(),
  };

  console.log(`Heartbeat received from ${shopfloor} at ${shopfloors[shopfloor].lastActive}`);
  res.sendStatus(200);
});

// ===== Status endpoint =====
app.get("/status", (req, res) => {
  res.json(shopfloors);
});

// ===== Auto mark inactive if no heartbeat =====
setInterval(() => {
  const now = Date.now();
  const timeout = 9 * 1000; // 9 seconds of no heartbeat → inactive

  Object.keys(shopfloors).forEach((sf) => {
    const last = shopfloors[sf].lastActive
      ? new Date(shopfloors[sf].lastActive).getTime()
      : 0;

    if (now - last > timeout) {
      shopfloors[sf].active = false;
    }
  });
}, 4000); // check every 2 seconds
// ===== Start server =====
const PORT = 4001;
app.listen(PORT, () => {
  console.log(`Heartbeat server running on http://localhost:${PORT}`);
});
