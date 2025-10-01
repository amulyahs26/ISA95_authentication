import React, { useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";

function Register() {
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const navigate = useNavigate();

    const handleRegister = async (e) => {
        e.preventDefault();
        try {
            await axios.post("http://localhost:4200/register", {
                username,
                password,
            });
            alert("Registration successfull please login.");
            navigate("/login");
        }   catch(err) {
            alert("Registration failed: " +err.response?.data?.message);
        }
    };
    return (
        <div style={{ padding: "20px"}}>
            <h2>Register</h2>
            <form onSubmit={handleRegister}>
                <input
                    type="text"
                    placeholder="Username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                /><br /><br />
                <input 
                    type="password"
                    placeholder="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                /><br /> <br />
                <button type="submit">Register</button>
            </form>
        </div>
    )
}

export default Register;