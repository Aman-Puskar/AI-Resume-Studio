import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { deleteUser, getMembers, registerUser, updateUser } from '../services/authApi'
import Icon from './Icon'

const MEMBERS_PAGE_SIZE = 6

function formatCell(value) {
  if (value === null || value === undefined) return '-'
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

const EMPTY_MEMBER_FORM = {
  name: '',
  username: '',
  email: '',
  password: '',
  role: 'user',
}

function getMemberId(member) {
  return member.user_id ?? member.id
}

function MembersPage() {
  const [members, setMembers] = useState([])
  const [isLoadingMembers, setIsLoadingMembers] = useState(true)
  const [membersError, setMembersError] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [form, setForm] = useState({ ...EMPTY_MEMBER_FORM })
  const [formError, setFormError] = useState('')
  const [editingMember, setEditingMember] = useState(null)
  const [isUpdateConfirmationOpen, setIsUpdateConfirmationOpen] = useState(false)
  const [updateError, setUpdateError] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const [deletingUserId, setDeletingUserId] = useState(null)
  const [deleteError, setDeleteError] = useState('')
  const [memberPendingDelete, setMemberPendingDelete] = useState(null)
  const [successMessage, setSuccessMessage] = useState('')

  const refreshMembers = useCallback(async () => {
    setIsLoadingMembers(true)
    setMembersError('')
    try {
      setMembers(await getMembers())
    } catch (error) {
      setMembersError(error instanceof Error ? error.message : 'Could not load users.')
    } finally {
      setIsLoadingMembers(false)
    }
  }, [])

  useEffect(() => {
    let isActive = true

    getMembers()
      .then((records) => {
        if (isActive) setMembers(records)
      })
      .catch((error) => {
        if (isActive) {
          setMembersError(error instanceof Error ? error.message : 'Could not load users.')
        }
      })
      .finally(() => {
        if (isActive) setIsLoadingMembers(false)
      })

    return () => {
      isActive = false
    }
  }, [])

  useEffect(() => {
    if (!successMessage) return undefined

    const timeout = window.setTimeout(() => setSuccessMessage(''), 3500)
    return () => window.clearTimeout(timeout)
  }, [successMessage])

  useEffect(() => {
    if (!isSearchOpen) return undefined

    function handleSearchKeyDown(event) {
      if (event.key === 'Escape') {
        setIsSearchOpen(false)
        setSearchInput('')
        setCurrentPage(1)
      }
    }

    window.addEventListener('keydown', handleSearchKeyDown)
    return () => window.removeEventListener('keydown', handleSearchKeyDown)
  }, [isSearchOpen])

  const closeModal = useCallback(() => {
    if (isSubmitting) return
    setIsModalOpen(false)
    setForm({ ...EMPTY_MEMBER_FORM })
    setShowPassword(false)
    setFormError('')
    setEditingMember(null)
    setIsUpdateConfirmationOpen(false)
    setUpdateError('')
  }, [isSubmitting])

  const closeDeleteDialog = useCallback(() => {
    if (deletingUserId !== null) return
    setMemberPendingDelete(null)
    setDeleteError('')
  }, [deletingUserId])

  const columns = [...new Set(members.flatMap((member) => Object.keys(member)))]
    .filter((column) => !/password|token|secret|credential/i.test(column))
  const normalizedSearch = searchInput.trim().toLocaleLowerCase()
  const filteredMembers = normalizedSearch
    ? members.filter((member) => columns.some((column) =>
      formatCell(member[column]).toLocaleLowerCase().includes(normalizedSearch),
    ))
    : members
  const sortedMembers = [...filteredMembers].sort((first, second) =>
    String(first.name ?? '').localeCompare(String(second.name ?? ''), undefined, {
      numeric: true,
      sensitivity: 'base',
    }),
  )
  const pageCount = Math.max(1, Math.ceil(sortedMembers.length / MEMBERS_PAGE_SIZE))
  const activePage = Math.min(currentPage, pageCount)
  const firstVisibleIndex = (activePage - 1) * MEMBERS_PAGE_SIZE
  const visibleMembers = sortedMembers.slice(firstVisibleIndex, firstVisibleIndex + MEMBERS_PAGE_SIZE)

  useEffect(() => {
    if (!isModalOpen) return undefined

    function handleKeyDown(event) {
      if (event.key === 'Escape' && !isSubmitting) closeModal()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [closeModal, isModalOpen, isSubmitting])

  useEffect(() => {
    if (!memberPendingDelete || deletingUserId !== null) return undefined

    function handleKeyDown(event) {
      if (event.key === 'Escape') closeDeleteDialog()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [closeDeleteDialog, memberPendingDelete, deletingUserId])

  function updateForm(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
    setFormError('')
    setUpdateError('')
  }

  function openAddUserModal() {
    setEditingMember(null)
    setIsUpdateConfirmationOpen(false)
    setForm({ ...EMPTY_MEMBER_FORM })
    setShowPassword(false)
    setFormError('')
    setUpdateError('')
    setIsModalOpen(true)
  }

  function openEditUserModal(member) {
    setEditingMember(member)
    setIsUpdateConfirmationOpen(false)
    setForm({
      name: typeof member.name === 'string' ? member.name : '',
      username: typeof member.username === 'string' ? member.username : '',
      email: typeof member.email === 'string' ? member.email : '',
      password: '',
      role: typeof member.role === 'string' ? member.role.toLowerCase() : '',
    })
    setShowPassword(false)
    setFormError('')
    setUpdateError('')
    setIsModalOpen(true)
  }

  function clearUserSearch() {
    setSearchInput('')
    setCurrentPage(1)
  }

  function closeSearch() {
    setIsSearchOpen(false)
    clearUserSearch()
  }

  async function confirmDeleteUser() {
    if (!memberPendingDelete) return
    const userId = getMemberId(memberPendingDelete)
    if (userId === null || userId === undefined || String(userId).trim() === '') return

    const userName = memberPendingDelete.name || 'User'
    setDeleteError('')
    setDeletingUserId(userId)
    try {
      await deleteUser(userId)
      setMembers((current) => current.filter((member) => String(getMemberId(member)) !== String(userId)))
      setMemberPendingDelete(null)
      setSuccessMessage(`${userName} was deleted successfully.`)
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'User deletion failed. Please try again.')
    } finally {
      setDeletingUserId(null)
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const user = {
      name: form.name.trim(),
      username: form.username.trim(),
      email: form.email.trim(),
      role: form.role,
    }

    if (
      !user.name
      || !user.username
      || !user.email
      || !['admin', 'user'].includes(user.role)
      || (!editingMember && !form.password)
    ) {
      setFormError('Complete all required fields before submitting.')
      return
    }

    if (editingMember) {
      const userId = getMemberId(editingMember)
      if (userId === null || userId === undefined || String(userId).trim() === '') {
        setFormError('This user cannot be updated because the account ID is missing.')
        return
      }
      setUpdateError('')
      setIsUpdateConfirmationOpen(true)
      return
    }

    setIsSubmitting(true)
    try {
      await registerUser({ ...user, password: form.password })
      setIsModalOpen(false)
      setForm({ ...EMPTY_MEMBER_FORM })
      setShowPassword(false)
      setFormError('')
      clearUserSearch()
      setCurrentPage(1)
      await refreshMembers()
      setSuccessMessage('User created successfully.')
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'User registration failed. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  async function confirmUpdateUser() {
    if (!editingMember) return
    const userId = getMemberId(editingMember)
    if (userId === null || userId === undefined || String(userId).trim() === '') {
      setUpdateError('This user cannot be updated because the account ID is missing.')
      return
    }

    setIsSubmitting(true)
    setUpdateError('')
    try {
      await updateUser(userId, {
        name: form.name.trim(),
        username: form.username.trim(),
        email: form.email.trim(),
        role: form.role,
        password: form.password,
      })
      setIsModalOpen(false)
      setIsUpdateConfirmationOpen(false)
      setEditingMember(null)
      setForm({ ...EMPTY_MEMBER_FORM })
      setShowPassword(false)
      clearUserSearch()
      await refreshMembers()
      setSuccessMessage('User updated successfully.')
    } catch (error) {
      setUpdateError(error instanceof Error ? error.message : 'User update failed. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="subpage members-page">
      <div className="members-page-heading">
        <h1 className="subpage-heading">
          <Icon name="users" size={26} />
          Users
        </h1>
        <div className="members-page-actions">
          <div className={`users-search${isSearchOpen ? ' is-open' : ''}`} role="search">
            {isSearchOpen ? (
              <>
                <label className="visually-hidden" htmlFor="users-search-input">Search users</label>
                <div className="users-search-field">
                  <Icon name="search" size={18} />
                  <input
                    autoFocus
                    id="users-search-input"
                    type="search"
                    value={searchInput}
                    onChange={(event) => {
                      setSearchInput(event.target.value)
                      setCurrentPage(1)
                    }}
                    placeholder="Search users..."
                    autoComplete="off"
                  />
                  <button
                    className="users-search-close"
                    type="button"
                    onClick={closeSearch}
                    aria-label="Close user search"
                    title="Close search"
                  >
                    <Icon name="close" size={17} />
                  </button>
                </div>
              </>
            ) : (
              <button
                className="users-search-toggle"
                type="button"
                onClick={() => setIsSearchOpen(true)}
                aria-label="Search users"
                aria-expanded="false"
                title="Search users"
              >
                <Icon name="search" size={20} />
              </button>
            )}
          </div>
          <button
            className="primary-button add-member-button"
            type="button"
            onClick={openAddUserModal}
          >
            <Icon name="users" size={18} /> Add New User
          </button>
        </div>
      </div>

      <div className="member-management-box">
        {isLoadingMembers && <p className="records-message" role="status">Loading users...</p>}
        {membersError && (
          <>
            <p className="feedback-message feedback-error" role="alert">{membersError}</p>
            <button className="outline-button" type="button" onClick={refreshMembers}>Retry</button>
          </>
        )}
        {!isLoadingMembers && !membersError && members.length === 0 && (
          <p className="members-empty">No users found.</p>
        )}
        {!isLoadingMembers && !membersError && members.length > 0 && filteredMembers.length === 0 && (
          <p className="members-empty">No users match your search.</p>
        )}
        {filteredMembers.length > 0 && (
          <div
            className="records-table-container search-results-table-container"
            key={`${normalizedSearch}-${activePage}`}
          >
            <table className="records-table members-table">
              <thead>
                <tr>
                  <th scope="col">No.</th>
                  {columns.map((column) => (
                    <th scope="col" key={column}>
                      {column.charAt(0).toUpperCase() + column.slice(1)}
                    </th>
                  ))}
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleMembers.map((member, index) => (
                  <tr
                    key={getMemberId(member) ?? member.email ?? member.username ?? index}
                    style={{ animationDelay: `${index * 35}ms` }}
                  >
                    <td>{firstVisibleIndex + index + 1}</td>
                    {columns.map((column) => {
                      const value = member[column]
                      const role = column.toLowerCase() === 'role' && typeof value === 'string'
                        ? value.toLowerCase()
                        : ''
                      const cellContent = role === 'admin' || role === 'user'
                        ? <span className={`member-role-badge role-${role}`}>{role === 'admin' ? 'Admin' : 'User'}</span>
                        : formatCell(value)
                      return (
                        <td key={column}>{cellContent}</td>
                      )
                    })}
                    <td>
                      <div className="member-actions">
                        <button
                          className="member-edit-icon-button"
                          type="button"
                          onClick={() => openEditUserModal(member)}
                          disabled={isSubmitting || deletingUserId !== null}
                          aria-label={`Edit user ${member.name ?? getMemberId(member)}`}
                          title="Edit user"
                        >
                          <Icon name="edit" size={17} />
                        </button>
                        <button
                          className="member-delete-icon-button"
                          type="button"
                          onClick={() => {
                            setDeleteError('')
                            setMemberPendingDelete(member)
                          }}
                          disabled={
                            getMemberId(member) === null
                            || getMemberId(member) === undefined
                            || String(getMemberId(member)).trim() === ''
                            || deletingUserId !== null
                            || isSubmitting
                          }
                          aria-label={`Delete user ${member.name ?? getMemberId(member)}`}
                          title="Delete user"
                        >
                          <Icon name="trash" size={17} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {filteredMembers.length > 0 && (
          <div className="records-pagination">
            <p className="records-pagination-summary">
              Showing <strong>{firstVisibleIndex + 1}-{Math.min(firstVisibleIndex + MEMBERS_PAGE_SIZE, filteredMembers.length)}</strong> of <strong>{filteredMembers.length}</strong> users
            </p>
            <div className="records-pagination-controls">
              <button
                className="records-page-button"
                type="button"
                onClick={() => setCurrentPage(activePage - 1)}
                disabled={activePage === 1}
                aria-label="Previous users page"
              >
                <Icon name="chevronLeft" size={19} />
              </button>
              <span className="records-page-status">Page <strong>{activePage}</strong> of {pageCount}</span>
              <button
                className="records-page-button"
                type="button"
                onClick={() => setCurrentPage(activePage + 1)}
                disabled={activePage === pageCount}
                aria-label="Next users page"
              >
                <Icon name="chevronRight" size={19} />
              </button>
            </div>
          </div>
        )}
      </div>

      {memberPendingDelete && createPortal(
        <div
          className="member-modal-backdrop"
          onMouseDown={(event) => {
            if (deletingUserId === null && event.target === event.currentTarget) closeDeleteDialog()
          }}
        >
          <section
            className="member-modal member-confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-user-title"
            aria-describedby="delete-user-description"
          >
            <div className="member-modal-heading">
              <div>
                <h2 id="delete-user-title">Delete user?</h2>
                <p id="delete-user-description" className="member-modal-description">
                  Are you sure you want to delete <strong>{memberPendingDelete.name || 'this user'}</strong>?
                </p>
              </div>
            </div>
            {deleteError && <p className="feedback-message feedback-error" role="alert">{deleteError}</p>}
            <div className="member-form-actions">
              <button
                className="outline-button"
                type="button"
                onClick={closeDeleteDialog}
                disabled={deletingUserId !== null}
                autoFocus
              >
                No
              </button>
              <button
                className="primary-button member-confirm-delete"
                type="button"
                onClick={confirmDeleteUser}
                disabled={deletingUserId !== null}
                aria-busy={deletingUserId !== null}
              >
                {deletingUserId !== null
                  ? <><span className="spinner" /> Deleting...</>
                  : 'Yes'}
              </button>
            </div>
          </section>
        </div>,
        document.body,
      )}

      {successMessage && createPortal(
        <div className="user-action-toast" role="status" aria-live="polite">
          <Icon name="check" size={18} />
          <span>{successMessage}</span>
          <button type="button" onClick={() => setSuccessMessage('')} aria-label="Dismiss notification">
            <Icon name="close" size={16} />
          </button>
        </div>,
        document.body,
      )}

      {isModalOpen && createPortal(
        <div
          className="member-modal-backdrop"
          onMouseDown={(event) => {
            if (!isSubmitting && event.target === event.currentTarget) closeModal()
          }}
        >
          <section
            className="member-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="member-modal-title"
          >
            <div className="member-modal-heading">
              <div>
                <h2 id="member-modal-title">{editingMember ? 'Edit User' : 'Add New User'}</h2>
                <p className="member-modal-description">
                  {editingMember
                    ? 'Update the account details. Leave password blank to keep the current password.'
                    : 'Create an account and choose its workspace role.'}
                </p>
              </div>
              <button
                className="icon-button member-modal-close"
                type="button"
                onClick={closeModal}
                disabled={isSubmitting}
                aria-label="Close dialog"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            {isUpdateConfirmationOpen ? (
              <div className="member-update-confirmation">
                <h3>Confirm user update</h3>
                <p>
                  Update <strong>{editingMember?.name || 'this user'}</strong> with the changes you entered?
                </p>
                {updateError && <p className="feedback-message feedback-error" role="alert">{updateError}</p>}
                <div className="member-form-actions">
                  <button
                    className="outline-button"
                    type="button"
                    onClick={() => {
                      setIsUpdateConfirmationOpen(false)
                      setUpdateError('')
                    }}
                    disabled={isSubmitting}
                  >
                    No, Continue Editing
                  </button>
                  <button
                    className="primary-button"
                    type="button"
                    onClick={confirmUpdateUser}
                    disabled={isSubmitting}
                    aria-busy={isSubmitting}
                  >
                    {isSubmitting
                      ? <><span className="spinner" /> Updating...</>
                      : <><Icon name="check" size={18} /> Yes, Update</>}
                  </button>
                </div>
              </div>
            ) : (
            <form className="member-form" onSubmit={handleSubmit}>
              <div className="member-form-grid">
                <label className="member-field" htmlFor="member-name">
                  Name
                  <input
                    autoFocus
                    id="member-name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    value={form.name}
                    onChange={updateForm}
                    disabled={isSubmitting}
                    required
                  />
                </label>
                <label className="member-field" htmlFor="member-username">
                  User Name
                  <input
                    id="member-username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    value={form.username}
                    onChange={updateForm}
                    disabled={isSubmitting}
                    required
                  />
                </label>
                <label className="member-field" htmlFor="member-email">
                  Email
                  <input
                    id="member-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={form.email}
                    onChange={updateForm}
                    disabled={isSubmitting}
                    required
                  />
                </label>
                <div className="member-field">
                  <label htmlFor="member-password">
                    Password{editingMember ? ' (Optional)' : ''}
                  </label>
                  <div className="input-wrap member-password-wrap">
                    <input
                      id="member-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={form.password}
                      onChange={updateForm}
                      disabled={isSubmitting}
                      required={!editingMember}
                      placeholder={editingMember ? 'Leave blank to keep current password' : ''}
                    />
                    <button
                      className="icon-button input-toggle"
                      type="button"
                      onClick={() => setShowPassword((current) => !current)}
                      disabled={isSubmitting}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      <Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} />
                    </button>
                  </div>
                </div>
              </div>

              <fieldset className="member-role-fieldset">
                <legend>Role</legend>
                <div className="member-role-options">
                  <label className={`member-role-option${form.role === 'admin' ? ' is-selected' : ''}`}>
                    <input
                      type="radio"
                      name="role"
                      value="admin"
                      checked={form.role === 'admin'}
                      onChange={updateForm}
                      disabled={isSubmitting}
                    />
                    <span className="member-role-icon"><Icon name="shield" size={21} /></span>
                    <span className="member-role-copy">
                      <strong>Admin</strong>
                      <small>Manage workspace</small>
                    </span>
                  </label>
                  <label className={`member-role-option${form.role === 'user' ? ' is-selected' : ''}`}>
                    <input
                      type="radio"
                      name="role"
                      value="user"
                      checked={form.role === 'user'}
                      onChange={updateForm}
                      disabled={isSubmitting}
                    />
                    <span className="member-role-icon"><Icon name="users" size={21} /></span>
                    <span className="member-role-copy">
                      <strong>User</strong>
                      <small>Search resumes</small>
                    </span>
                  </label>
                </div>
              </fieldset>

              {formError && <p className="feedback-message feedback-error" role="alert">{formError}</p>}

              <div className="member-form-actions">
                <button className="outline-button" type="button" onClick={closeModal} disabled={isSubmitting}>Cancel</button>
                <button className="primary-button" type="submit" disabled={isSubmitting}>
                  {isSubmitting
                    ? <><span className="spinner" /> {editingMember ? 'Updating...' : 'Adding...'}</>
                    : <><Icon name="check" size={18} /> {editingMember ? 'Update User' : 'Add User'}</>}
                </button>
              </div>
            </form>
            )}
          </section>
        </div>,
        document.body,
      )}
    </section>
  )
}

export default MembersPage
