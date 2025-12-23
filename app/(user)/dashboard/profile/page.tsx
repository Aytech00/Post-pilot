/** @format */
import { requireUser } from "@/lib/session";

export default async function ProfilePage() {
  const user = await requireUser();

  return (
    <div className="space-y-6">
      <div className="bg-white border border-gray-200 p-6">
        <h1 className="text-2xl font-bold text-gray-900">Profile</h1>
        <p className="text-gray-600 mt-1">
          Your account details and preferences.
        </p>

        <div className="mt-6 space-y-2 text-sm">
          <div>
            <span className="text-gray-500">Name:</span>{" "}
            <span className="text-gray-900 font-medium">{user.name}</span>
          </div>
          <div>
            <span className="text-gray-500">Email:</span>{" "}
            <span className="text-gray-900 font-medium">{user.email}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
