const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const cookieParser = require("cookie-parser");

// ERP router
const erpRouter = require("./erp");

// === NEW for OAuth ===
const passport = require("passport");
const GoogleStrategy = require("passport-google-oauth20").Strategy;
const session = require("express-session");

const app = express();
const PORT = 4100;
const JWT_SECRET =
  "b2e4f9a57d8f459adcb8a15fb88f03b9a431cdf15453c8f90a427f48f66079c25c7c87024aa623d3f85c3c8d927b6b9aee843fa10f3b417c7dc01fb18c0b6a90";

// ===== Middleware =====
app.use(cookieParser());
app.use(
  cors({ origin: "http://localhost:3000", credentials: true })
);
app.use(bodyParser.json());

// === NEW session + passport ===
app.use(
  session({
    secret: "your_session_secret",
    resave: false,
    saveUninitialized: false,
  })
);
app.use(passport.initialize());
app.use(passport.session());

// Mount ERP API
app.use("/api/erp", erpRouter);

// ===== Connect to MongoDB =====
mongoose.connect("mongodb://localhost:27017/authDB");

const db = mongoose.connection;
db.on("error", console.error.bind(console, "MongoDB connection error:"));
db.once("open", () => console.log("Connected to MongoDB"));

// ===== User Schema =====
const userSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: { type: String, required: true },
});

// Hash password before saving
userSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

const User = mongoose.model("User", userSchema);

// ===== Register Endpoint =====
app.post("/register", async (req, res) => {
  const { userId, password, role } = req.body;
  if (!userId || !password || !role)
    return res
      .status(400)
      .json({ success: false, message: "All fields are required" });

  try {
    const existingUser = await User.findOne({
      userId: userId.toUpperCase(),
    });
    if (existingUser) {
      return res
        .status(400)
        .json({ success: false, message: "User already exists" });
    }

    const newUser = new User({
      userId: userId.toUpperCase(),
      password,
      role,
    });

    await newUser.save();
    res.json({ success: true, message: "User registered successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// ===== Login Endpoint with JWT + Cookie =====
app.post("/login", async (req, res) => {
  const { userId, password } = req.body;
  if (!userId || !password)
    return res
      .status(400)
      .json({ success: false, message: "Enter both ID and password" });

  try {
    const user = await User.findOne({
      userId: userId.toUpperCase(),
    });
    if (!user)
      return res
        .status(401)
        .json({ success: false, message: "Invalid credentials" });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch)
      return res
        .status(401)
        .json({ success: false, message: "Invalid credentials" });

    // Create JWT token (expires in 1h)
    const token = jwt.sign(
      { userId: user.userId, role: user.role },
      JWT_SECRET,
      {
        expiresIn: "1h",
      }
    );

    // Store token in httpOnly cookie
    res.cookie("token", token, {
      httpOnly: true,
      secure: false, // set true if using HTTPS in production
      sameSite: "lax",
      maxAge: 3600000, // 1 hour
    });

    res.json({
      success: true,
      userId: user.userId,
      role: user.role,
      message: "Login successful",
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// ===== JWT Middleware for Protected Routes =====
const authenticateToken = (req, res, next) => {
  // read token from cookie first
  let token = req.cookies.token;

  // if not in cookie, check authorization header
  if (!token && req.headers["authorization"]) {
    const authHeader = req.headers["authorization"];
    token = authHeader && authHeader.split(" ")[1]; // Bearer TOKEN
  }

  if (!token) return res.sendStatus(401);

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.sendStatus(403); // invalid token
    req.user = user;
    next();
  });
};

app.get("/api/me", authenticateToken, (req, res) => {
  res.json({ userId: req.user.userId, role: req.user.role });
});
// ===== Example Protected Route =====
app.get("/protected", authenticateToken, (req, res) => {
  res.json({
    message: `Hello ${req.user.userId}, you have access!`,
    role: req.user.role,
  });
});

// ===== Logout Endpoint =====
app.post("/logout", (req, res) => {
  res.clearCookie("token");
  res.json({ success: true, message: "Logged out successfully" });
});

// ====== GOOGLE OAUTH ======

// configure Google OAuth strategy
passport.use(
  new GoogleStrategy(
    {
      clientID: "1028833884177-kiq17m67mqhl4edultkg4c52obvsaqqq.apps.googleusercontent.com",
      clientSecret: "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",
      callbackURL: "http://localhost:4100/auth/google/callback",
    },
    async (accessToken, refreshToken, profile, done) => {
      try {
        const email = profile.emails[0].value.toUpperCase();
        let user = await User.findOne({ userId: email });
        if (!user) {
          // create new user with default role
          user = new User({
            userId: email,
            password: "GOOGLE_OAUTH", // dummy password
            role: "erp",
          });
          await user.save();
        }
        return done(null, user);
      } catch (err) {
        return done(err, null);
      }
    }
  )
);

passport.serializeUser((user, done) => {
  done(null, user.id);
});

passport.deserializeUser(async (id, done) => {
  const user = await User.findById(id);
  done(null, user);
});

// start Google login
app.get(
  "/auth/google",
  passport.authenticate("google", { scope: ["profile", "email"], prompt: "select_account"})
);

// handle callback
app.get(
  "/auth/google/callback",
  passport.authenticate("google", {
    failureRedirect: "http://localhost:3000/",
  }),
  (req, res) => {
    const user = req.user;
    // Create JWT token
    const token = jwt.sign(
      { userId: user.userId, role: user.role },
      JWT_SECRET,
      { expiresIn: "1h" }
    );

    res.cookie("token", token, {
      httpOnly: true,
      secure: false,
      sameSite: "lax",
      maxAge: 3600000,
    });

    // Send user info to frontend via query parameter:
    const userParam = encodeURIComponent(JSON.stringify({
      userId: user.userId,
      role: user.role,
    }));

    res.redirect(`http://localhost:3000/dashboard?user=${userParam}`);
  }
);
// ===== Start Server =====
app.listen(PORT, () =>
  console.log(`Auth server running on http://localhost:${PORT}`)
);
