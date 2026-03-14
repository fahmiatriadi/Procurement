import { useState } from "react";
import { 
  useListUsers, 
  useCreateUser, 
  useUpdateUser, 
  useDeleteUser,
  useListRoles,
  useListTenants,
  getListUsersQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { SidebarLayout } from "@/components/layout/SidebarLayout";
import { Button, Input, Label, Modal, Badge, Card } from "@/components/ui";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { format } from "date-fns";
import { Plus, Search, Edit2, Trash2, Users as UsersIcon, CheckCircle, AlertCircle } from "lucide-react";

import { useAuth } from "@/hooks/use-auth";

function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-3 p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm">
      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
      <span>{message}</span>
    </div>
  );
}

function SuccessBanner({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-3 p-3 rounded-xl bg-green-500/10 border border-green-500/20 text-green-700 text-sm">
      <CheckCircle className="h-4 w-4 shrink-0 mt-0.5" />
      <span>{message}</span>
    </div>
  );
}

const userSchema = z.object({
  name: z.string().min(2, "Name is required"),
  email: z.string().email("Invalid email"),
  password: z.string().optional(),
  phone: z.string().optional().or(z.literal("")),
  roleId: z.coerce.number().min(1, "Role is required"),
  tenantId: z.coerce.number().optional().nullable().transform(v => v ? v : null),
  isActive: z.boolean().default(true),
});

type UserForm = z.infer<typeof userSchema>;

export default function Users() {
  const { isSuperadmin, isAdmin, user: currentUser } = useAuth();
  const [search, setSearch] = useState("");
  const [isCreateModalOpen, setCreateModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<any>(null);
  const [deletingUser, setDeletingUser] = useState<any>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const queryClient = useQueryClient();
  const { data, isLoading } = useListUsers({ search });
  const { data: roles } = useListRoles();
  const { data: tenants } = useListTenants();

  // Admin cannot create or assign Superadmin — filter it out from their dropdown
  const availableRoles = isSuperadmin
    ? roles
    : roles?.filter(r => r.slug !== "superadmin");

  const showSuccess = (msg: string) => {
    setSuccessMessage(msg);
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  const { mutate: createUser, isPending: isCreating } = useCreateUser({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
        setCreateModalOpen(false);
        createForm.reset();
        setCreateError(null);
        showSuccess("User created successfully!");
      },
      onError: (err: any) => {
        const msg = err?.data?.message || err?.message || "Failed to create user.";
        const isDuplicate = msg.toLowerCase().includes("duplicate") || msg.toLowerCase().includes("unique") || msg.toLowerCase().includes("already");
        setCreateError(isDuplicate ? "A user with this email already exists." : msg);
      },
    }
  });

  const { mutate: updateUser, isPending: isUpdating } = useUpdateUser({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
        setEditingUser(null);
        setEditError(null);
        showSuccess("User updated successfully!");
      },
      onError: (err: any) => {
        const msg = err?.data?.message || err?.message || "Failed to update user.";
        setEditError(msg);
      },
    }
  });

  const { mutate: deleteUser, isPending: isDeleting } = useDeleteUser({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
        setDeletingUser(null);
        showSuccess("User deleted successfully!");
      },
      onError: (err: any) => {
        const msg = err?.data?.message || err?.message || "Failed to delete user.";
        alert(msg);
      },
    }
  });

  const createForm = useForm<UserForm>({ resolver: zodResolver(userSchema) });
  const editForm = useForm<UserForm>({ resolver: zodResolver(userSchema) });

  const openCreate = () => {
    createForm.reset({
      name: "", email: "", password: "", phone: "", isActive: true,
      // Admin users always create within their own tenant — no selection needed
      tenantId: isSuperadmin ? null : currentUser.tenantId,
      roleId: undefined
    });
    setCreateError(null);
    setCreateModalOpen(true);
  };

  const openEdit = (user: any) => {
    editForm.reset({
      ...user,
      password: "",
    });
    setEditError(null);
    setEditingUser(user);
  };

  const submitCreate = (data: UserForm) => {
    if (!data.password) return createForm.setError("password", { message: "Password required for new users" });
    createUser({ data: data as any });
  };

  const submitEdit = (data: UserForm) => {
    const payload = { ...data };
    if (!payload.password) delete payload.password;
    updateUser({ id: editingUser.id, data: payload as any });
  };

  const getRoleBadge = (slug: string) => {
    if (slug === 'superadmin') return 'superadmin';
    if (slug === 'admin') return 'admin';
    return 'ga';
  };

  return (
    <SidebarLayout>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-display font-bold text-primary">Users</h1>
          <p className="text-muted-foreground mt-1">Manage system access and roles.</p>
        </div>
        <Button onClick={openCreate} className="w-full md:w-auto">
          <Plus className="mr-2 h-4 w-4" /> Add User
        </Button>
      </div>

      {successMessage && (
        <div className="mb-4">
          <SuccessBanner message={successMessage} />
        </div>
      )}

      <Card className="overflow-hidden bg-white/50 backdrop-blur-sm">
        <div className="p-4 border-b border-border bg-white flex items-center gap-4">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input 
              placeholder="Search users..." 
              className="pl-9 bg-secondary/30"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-muted-foreground uppercase bg-secondary/30 border-b border-border">
              <tr>
                <th className="px-6 py-4 font-semibold">User</th>
                <th className="px-6 py-4 font-semibold">Role</th>
                {isSuperadmin && <th className="px-6 py-4 font-semibold">Tenant</th>}
                <th className="px-6 py-4 font-semibold">Status</th>
                <th className="px-6 py-4 font-semibold">Created</th>
                <th className="px-6 py-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr><td colSpan={6} className="px-6 py-8 text-center text-muted-foreground">Loading users...</td></tr>
              ) : data?.data?.length === 0 ? (
                <tr><td colSpan={6} className="px-6 py-12 text-center">
                  <UsersIcon className="mx-auto h-12 w-12 text-muted-foreground/50 mb-3" />
                  <p className="text-lg font-medium text-foreground">No users found</p>
                  <p className="text-muted-foreground">Get started by creating a new user.</p>
                </td></tr>
              ) : (
                data?.data?.map((u) => (
                  <tr key={u.id} className="hover:bg-secondary/20 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-semibold text-foreground flex items-center gap-2">
                        {u.name}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">{u.email}</div>
                    </td>
                    <td className="px-6 py-4">
                      <Badge variant={getRoleBadge(u.role?.slug || '')}>
                        {u.role?.name || 'Unknown'}
                      </Badge>
                    </td>
                    {isSuperadmin && (
                      <td className="px-6 py-4 text-muted-foreground">
                        {u.tenant?.name ? (
                          <>
                            <div className="font-medium text-foreground text-xs">{u.tenant.name}</div>
                            <div className="text-[10px] font-mono">{u.tenant.code}</div>
                          </>
                        ) : (
                          <span className="text-xs italic">System</span>
                        )}
                      </td>
                    )}
                    <td className="px-6 py-4">
                      <Badge variant={u.isActive ? "success" : "destructive"}>
                        {u.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                    <td className="px-6 py-4 text-muted-foreground text-xs">
                      {format(new Date(u.createdAt), 'MMM dd, yyyy')}
                    </td>
                    <td className="px-6 py-4 text-right space-x-2">
                      {/* Admin cannot edit Superadmin users */}
                      {(isSuperadmin || u.role?.slug !== "superadmin") && (
                        <Button variant="ghost" size="icon" onClick={() => openEdit(u)} className="h-8 w-8 text-blue-600 hover:text-blue-700 hover:bg-blue-50">
                          <Edit2 className="h-4 w-4" />
                        </Button>
                      )}
                      {currentUser.id !== u.id && (isSuperadmin || u.role?.slug !== "superadmin") && (
                        <Button variant="ghost" size="icon" onClick={() => setDeletingUser(u)} className="h-8 w-8 text-red-600 hover:text-red-700 hover:bg-red-50">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* CREATE MODAL */}
      <Modal isOpen={isCreateModalOpen} onClose={() => { setCreateModalOpen(false); setCreateError(null); }} title="Create New User">
        <form onSubmit={createForm.handleSubmit(submitCreate)} className="space-y-4">
          {createError && <ErrorBanner message={createError} />}
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <Label>Full Name</Label>
              <Input {...createForm.register("name")} error={!!createForm.formState.errors.name} />
              {createForm.formState.errors.name && <p className="text-xs text-destructive mt-1">{createForm.formState.errors.name.message}</p>}
            </div>
            <div>
              <Label>Email</Label>
              <Input {...createForm.register("email")} type="email" error={!!createForm.formState.errors.email} />
            </div>
            <div>
              <Label>Password</Label>
              <Input {...createForm.register("password")} type="password" error={!!createForm.formState.errors.password} />
              {createForm.formState.errors.password && <p className="text-xs text-destructive mt-1">{createForm.formState.errors.password.message}</p>}
            </div>
            <div>
              <Label>Phone</Label>
              <Input {...createForm.register("phone")} />
            </div>
            <div>
              <Label>Role</Label>
              <select 
                {...createForm.register("roleId")}
                className="flex h-11 w-full rounded-xl border-2 border-border bg-white px-4 py-2 text-sm focus-visible:outline-none focus-visible:border-accent"
              >
                <option value="">Select Role</option>
                {availableRoles?.map(r => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
              {createForm.formState.errors.roleId && <p className="text-xs text-destructive mt-1">Role is required</p>}
            </div>
            {/* Tenant selector: Superadmin only. Admin users always inherit their own tenant. */}
            {isSuperadmin && (
              <div className="col-span-2">
                <Label>Tenant (Optional for Superadmin)</Label>
                <select 
                  {...createForm.register("tenantId")}
                  className="flex h-11 w-full rounded-xl border-2 border-border bg-white px-4 py-2 text-sm focus-visible:outline-none focus-visible:border-accent"
                >
                  <option value="">No Tenant (System User)</option>
                  {tenants?.data?.map(t => (
                    <option key={t.id} value={t.id}>{t.name} ({t.code})</option>
                  ))}
                </select>
              </div>
            )}
            {isAdmin && (
              <div className="col-span-2 rounded-xl border-2 border-border bg-secondary/30 px-4 py-3 text-sm text-muted-foreground">
                User will be created in your tenant: <span className="font-semibold text-foreground">{currentUser?.tenant?.name || "your tenant"}</span>
              </div>
            )}
            <div className="col-span-2 flex items-center gap-2 mt-2">
              <input type="checkbox" id="create-isActive" {...createForm.register("isActive")} className="w-4 h-4 rounded border-border text-accent focus:ring-accent" />
              <Label htmlFor="create-isActive" className="mb-0 cursor-pointer">Active Account</Label>
            </div>
          </div>
          <div className="pt-4 flex justify-end gap-3 border-t border-border mt-6">
            <Button type="button" variant="outline" onClick={() => setCreateModalOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={isCreating}>Create User</Button>
          </div>
        </form>
      </Modal>

      {/* EDIT MODAL */}
      <Modal isOpen={!!editingUser} onClose={() => { setEditingUser(null); setEditError(null); }} title="Edit User">
        <form onSubmit={editForm.handleSubmit(submitEdit)} className="space-y-4">
          {editError && <ErrorBanner message={editError} />}
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <Label>Full Name</Label>
              <Input {...editForm.register("name")} error={!!editForm.formState.errors.name} />
            </div>
            <div>
              <Label>Email</Label>
              <Input {...editForm.register("email")} type="email" error={!!editForm.formState.errors.email} />
            </div>
            <div>
              <Label>Password</Label>
              <Input {...editForm.register("password")} type="password" placeholder="Leave blank to keep current" />
            </div>
            <div>
              <Label>Phone</Label>
              <Input {...editForm.register("phone")} />
            </div>
            <div>
              <Label>Role</Label>
              <select 
                {...editForm.register("roleId")}
                className="flex h-11 w-full rounded-xl border-2 border-border bg-white px-4 py-2 text-sm focus-visible:outline-none focus-visible:border-accent"
              >
                {availableRoles?.map(r => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
            </div>
            {/* Only Superadmin can reassign tenants */}
            {isSuperadmin && (
              <div className="col-span-2">
                <Label>Tenant</Label>
                <select 
                  {...editForm.register("tenantId")}
                  className="flex h-11 w-full rounded-xl border-2 border-border bg-white px-4 py-2 text-sm focus-visible:outline-none focus-visible:border-accent"
                >
                  <option value="">No Tenant (System User)</option>
                  {tenants?.data?.map(t => (
                    <option key={t.id} value={t.id}>{t.name} ({t.code})</option>
                  ))}
                </select>
              </div>
            )}
            <div className="col-span-2 flex items-center gap-2 mt-2">
              <input type="checkbox" id="editUser-isActive" {...editForm.register("isActive")} className="w-4 h-4 rounded border-border text-accent focus:ring-accent" />
              <Label htmlFor="editUser-isActive" className="mb-0 cursor-pointer">Active Account</Label>
            </div>
          </div>
          <div className="pt-4 flex justify-end gap-3 border-t border-border mt-6">
            <Button type="button" variant="outline" onClick={() => setEditingUser(null)}>Cancel</Button>
            <Button type="submit" isLoading={isUpdating}>Save Changes</Button>
          </div>
        </form>
      </Modal>

      {/* DELETE MODAL */}
      <Modal isOpen={!!deletingUser} onClose={() => setDeletingUser(null)} title="Delete User">
        <p className="text-foreground">Are you sure you want to delete <strong>{deletingUser?.name}</strong>?</p>
        <p className="text-muted-foreground text-sm mt-2">This action is permanent and will remove their access to the system.</p>
        <div className="pt-6 flex justify-end gap-3 mt-4">
          <Button type="button" variant="outline" onClick={() => setDeletingUser(null)}>Cancel</Button>
          <Button variant="destructive" onClick={() => deleteUser({ id: deletingUser.id })} isLoading={isDeleting}>
            Yes, Delete User
          </Button>
        </div>
      </Modal>
    </SidebarLayout>
  );
}
