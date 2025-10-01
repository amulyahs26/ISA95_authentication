import React from "react";
import { Link, useNavigate } from "react-router-dom";

function Navbar() {
    const navigate = useNavigate();
    const token = localStorage.getItem("token");

    const handleLogout = () => {
        localStorage.removeItem("token");
        navigate("/login");
    };

    return (
        <nav style= { { padding: "10px", background: "#eee"}}>
            <Link to="/" style= { { marginRight: "10px" }}> Home</Link>
            <Link to="/about" style = { {marginRight: "10px"}}> About</Link>
            {token ? (
                <>
                <Link to="/profile" style = {{ marginRight: "10px"}}>Profile</Link>
                <button onClick={handleLogout}>Logout</button>
                </>
            ) : (
                <>
                    <Link to="/login" style={{ marginRight: "10px "}}>Login</Link>
                    <Link to="/register">Register</Link>
                </>
            )}
        </nav>
    );
}
export default Navbar;