import React from "react";
import { Link } from "react-router-dom";

function Landing() {
  return (
    <div className="w-full max-w-2xl p-10 bg-white rounded-2xl shadow-lg text-center">
      <h1 className="text-4xl font-bold mb-4">Welcome to MyApp</h1>
      <p className="text-gray-600 mb-6">
        This is a simple React + JWT demo app with authentication.
      </p>
      <div className="flex justify-center space-x-4">
        <Link
          to="/login"
          className="px-6 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
        >
          Login
        </Link>
        <Link
          to="/profile"
          className="px-6 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition"
        >
          Go to Profile
        </Link>
      </div>
    </div>
  );
}

export default Landing;
