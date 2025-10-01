const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const bodyParser = require("body-parser");

const app = express();
app.use(cors());
app.use(bodyParser.json());

const SECRET_KEY = "mysecretkey";

// Store users in-memory (for demo purposes)
const users = [
    {
        id: 1,
        username: "amulya",
        password: bcrypt.hashSync("123456", 8)
    }
];

// register endpoint
app.post("/register", (req, res) => {
    const { username, password } = req.body;
    // Check if user already exists
    const existingUser = users.find(u => u.username === username);
    if (existingUser) {
        return res.status(400).json({ message: "Username already exists" });
    }
    // Hash the password
    const hashedPassword = bcrypt.hashSync(password, 8);
    // Create new user
    const newUser = {
        id: users.length + 1,
        username,
        password: hashedPassword
    };
    users.push(newUser);

    res.json({ message: "User registered successfully", userId: newUser.id });
});

// login endpoint
app.post("/login", (req, res) => {
    const { username, password } = req.body;

    const user = users.find(u => u.username === username);
    if (!user) return res.status(401).json({ message: "Invalid username" });

    const passwordIsValid = bcrypt.compareSync(password, user.password);
    if (!passwordIsValid) return res.status(401).json({ message: "Invalid password" });

    const token = jwt.sign({ id: user.id }, SECRET_KEY, { expiresIn: "1h" });
    console.log("jwt", token);
    res.json({ token });
});

// verify token
function verifyToken(req, res, next) {
    const bearerHeader = req.headers["authorization"];
    if (!bearerHeader) return res.status(403).json({ message: "No token provided" });

    const token = bearerHeader.split(" ")[1];
    jwt.verify(token, SECRET_KEY, (err, decoded) => {
        if (err) return res.status(401).json({ message: "Unauthorized" });
        req.userId = decoded.id;
        next();
    });
}

// profile endpoint
app.get("/profile", verifyToken, (req, res) => {
    const user = users.find(u => u.id === req.userId);
    res.json({ id: user.id, username: user.username });
});

app.listen(4200, () => console.log("Server running on http://localhost:4200"));
