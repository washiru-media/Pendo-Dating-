
import { useEffect, useState } from "react";
import axios from "axios";

export default function AdminDashboard() {
  const [users, setUsers] = useState([]);
  const [reports, setReports] = useState([]);

  useEffect(() => {
    axios.get("http://localhost:5000/admin/users").then(res => setUsers(res.data));
    axios.get("http://localhost:5000/admin/reports").then(res => setReports(res.data));
  }, []);

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">Pendo Admin Dashboard</h1>
      <h2 className="text-xl font-semibold mt-4">Users</h2>
      <table className="w-full border">
        <thead>
          <tr>
            <th>Name</th><th>Email</th><th>Age</th><th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {users.map(u => (
            <tr key={u._id}>
              <td>{u.name}</td><td>{u.email}</td><td>{u.age}</td>
              <td><button className="bg-red-500 text-white px-2 py-1">Ban</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2 className="text-xl font-semibold mt-4">Reports</h2>
      <table className="w-full border">
        <thead>
          <tr><th>Reporter</th><th>Reported User</th><th>Reason</th><th>Message</th></tr>
        </thead>
        <tbody>
          {reports.map(r => (
            <tr key={r._id}>
              <td>{r.reporterId}</td><td>{r.reportedUserId}</td>
              <td>{r.reason}</td><td>{r.messageId || '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
