import React, { useEffect, useState } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin, { DateClickArg } from '@fullcalendar/interaction';
import {
    Modal,
    Form,
    Input,
    DatePicker,
    TimePicker,
    Button,
    Select,
    Switch,
    Drawer,
    Avatar,
    Descriptions,
    Divider,
    App,
    Badge,
    List,
    Typography
} from 'antd';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { UserOutlined, BellOutlined } from '@ant-design/icons';
import moment from 'moment';
import api from '../api/axios';
import axios from 'axios';
import { hasPermission } from '../utils/permissions';
import listPlugin from '@fullcalendar/list';
import './Dashboard.css'; // 👈 Import custom CSS

const { Option } = Select;

const Dashboard: React.FC = () => {
    const { message } = App.useApp();
    const [events, setEvents] = useState<any[]>([]);
    const [isEventModalOpen, setIsEventModalOpen] = useState(false);
    const [isEditMode, setIsEditMode] = useState(false);
    const [selectedEvent, setSelectedEvent] = useState<any>(null);
    const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
    const [form] = Form.useForm();
    const [inviteForm] = Form.useForm();
    const [userOptions, setUserOptions] = useState<any[]>([]);
    const [formError, setFormError] = useState<string | null>(null);
    const [startDate, setStartDate] = useState<any>(null);
    const [currentUser, setCurrentUser] = useState<any>(null);
    const [hasLoadedUsers, setHasLoadedUsers] = useState(false);
    const [calendarView, setCalendarView] = useState('timeGridWeek'); // 👈 filter control
    const [isProfileOpen, setIsProfileOpen] = useState(false);

    // Notifications State
    const [notifications, setNotifications] = useState<any[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [isNotificationOpen, setIsNotificationOpen] = useState(false);

    // Search & Filter State
    const [searchQuery, setSearchQuery] = useState('');
    const [filterParticipant, setFilterParticipant] = useState<number | null>(null);
    const [filterDateRange, setFilterDateRange] = useState<[any, any] | null>(null);
    const [filterConflicts, setFilterConflicts] = useState(false);

    const token = localStorage.getItem('token');

    // ─────────── FETCH CURRENT USER ─────────── //
    useEffect(() => {
        const fetchUser = async () => {
            try {
                const res = await api.get('/users/me');
                setCurrentUser(res.data);
            } catch {
                message.error('Failed to load profile');
            }
        };
        fetchUser();
    }, []);

    // ─────────── FETCH EVENTS ─────────── //
    const fetchEvents = async () => {
        try {
            const params: any = {};
            if (searchQuery) params.search = searchQuery;
            if (filterParticipant) params.participant_id = filterParticipant;
            if (filterDateRange) {
                params.start_date = filterDateRange[0].toISOString();
                params.end_date = filterDateRange[1].toISOString();
            }
            if (filterConflicts) params.conflicts_only = true;

            const res = await api.get('/events/', { params });
            const mappedEvents = res.data.map((e: any) => ({
                id: e.id,
                title: e.title,
                start: e.start_time,
                end: e.end_time,
                extendedProps: {
                    participants: e.participants || []
                }
            }));
            setEvents(mappedEvents);
            const hasFilters = searchQuery || filterParticipant || filterDateRange || filterConflicts;
            if (hasFilters) {
                if (mappedEvents.length > 0) {
                    message.success("Filters applied");
                } else {
                    message.info("No events found");
                }
            }
        } catch {
            message.error('Failed to load events');
        }
    };

    useEffect(() => {
        fetchEvents();
    }, [searchQuery, filterParticipant, filterDateRange, filterConflicts]); // Re-fetch when filters change

    // ─────────── FETCH NOTIFICATIONS ─────────── //
    const fetchNotifications = async () => {
        try {
            const res = await api.get('/notifications/');
            setNotifications(res.data);
            const unread = res.data.filter((n: any) => !n.is_read).length;
            setUnreadCount(unread);
        } catch {
            console.error("Failed to load notifications");
        }
    };

    const markAsRead = async (id: number) => {
        try {
            await api.put(`/notifications/${id}/read`);
            // Optimistically update UI
            setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n));
            setUnreadCount(prev => Math.max(0, prev - 1));
        } catch {
            message.error("Failed to mark as read");
        }
    };

    useEffect(() => {
        fetchNotifications();
        // Optional: Poll every 30 seconds
        const interval = setInterval(fetchNotifications, 30000);
        return () => clearInterval(interval);
    }, []);

    // ─────────── FETCH USERS ─────────── //

    // ─────────── FETCH USERS ─────────── //
    const fetchUsers = async () => {
        if (hasLoadedUsers) return;
        try {
            const res = await api.get('/users');
            setUserOptions(
                res.data.map((u: any) => ({
                    label: u.name,
                    value: u.id,
                }))
            );
            setHasLoadedUsers(true);
        } catch {
            console.error('Failed to fetch users');
        }
    };

    const onEventClick = (clickInfo: any) => {
        const { id, title, start, end, extendedProps } = clickInfo.event;
        const currentEvent = {
            id,
            title,
            start: moment(start),
            end: moment(end),
            participants: extendedProps?.participants || []
        };

        setIsEditMode(true);
        setSelectedEvent(currentEvent);
        setStartDate(moment(start));

        form.setFieldsValue({
            title: currentEvent.title,
            date: moment(start),
            start: moment(start),
            end: moment(end),
            participants: currentEvent.participants
        });

        setIsEventModalOpen(true);
    };

    // ─────────── EVENT CREATION ─────────── //
    const onDateClick = (arg: DateClickArg) => {
        if (!currentUser) {
            message.warning('Please wait, loading user info...');
            return;
        }

        if (
            currentUser.role === 'super_admin' ||
            hasPermission(currentUser?.permissions, 'can_create_events')
        ) {
            const clickedDate = moment(arg.date);
            setStartDate(clickedDate);
            setIsEditMode(false);
            setSelectedEvent(null);

            // Critical Fix: Reset form and set initial values when opening
            form.resetFields();
            form.setFieldsValue({
                date: clickedDate,
                start: clickedDate,
                end: clickedDate.clone().add(1, 'hour'),
            });

            setIsEventModalOpen(true);
        } else {
            message.warning('You do not have permission to create events.');
        }
    };

    const onEventFinish = async (values: any) => {
        try {
            setFormError(null);
            const date = values.date;
            const start = date.clone().set({
                hour: values.start.hour(),
                minute: values.start.minute(),
            });
            const end = date.clone().set({
                hour: values.end.hour(),
                minute: values.end.minute(),
            });

            const payload = {
                title: values.title,
                start_time: start.toISOString(),
                end_time: end.toISOString(),
                participants: values.participants || [],
            };

            if (isEditMode && selectedEvent) {
                await api.put(`/events/${selectedEvent.id}`, payload);
                message.success("Event updated successfully");
            } else {
                await api.post('/events/', payload);
                message.success("Event created successfully");
            }

            setIsEventModalOpen(false);
            form.resetFields(); // Clear form
            fetchEvents(); // Refresh events
            fetchNotifications(); // Refresh notifications
        } catch (err: any) {
            if (isEditMode) {
                message.error("Failed to update event");
            } else {
                if (err?.response?.status === 409) {
                    message.warning("This time slot is already booked");
                } else {
                    message.error("Failed to create event");
                }
            }
        }
    };

    const handleDeleteEvent = async () => {
        if (!selectedEvent) return;
        try {
            await api.delete(`/events/${selectedEvent.id}`);
            message.success("Event deleted");
            setIsEventModalOpen(false);
            fetchEvents();
            fetchNotifications();
        } catch {
            message.error("Failed to delete event");
        }
    };

    const handleEventModalClose = () => {
        setIsEventModalOpen(false);
        form.resetFields();
        setFormError(null);
        setStartDate(null);
    };

    const onInviteFinish = async (values: any) => {
        try {
            await axios.post('http://localhost:8000/users/invite-user', values, {
                headers: { Authorization: `Bearer ${token}` },
            });
            message.success('User invited successfully!');
            setIsInviteModalOpen(false);
            inviteForm.resetFields();
        } catch (error: any) {
            message.error(error?.response?.data?.detail || 'Failed to invite user.');
        }
    };

    // ─────────── PDF GENERATION ─────────── //
    const generatePDF = () => {
        const doc = new jsPDF();

        doc.setFontSize(18);
        doc.text("Event Schedule Report", 14, 20);

        doc.setFontSize(10);
        doc.text(`Generated on: ${new Date().toLocaleString()}`, 14, 30);

        const tableColumn = ["Title", "Date", "Time", "Participants"];
        const tableRows: any[] = [];

        events.forEach(event => {
            const start = moment(event.start);
            const end = moment(event.end);
            const dateStr = start.format('YYYY-MM-DD');
            const timeStr = `${start.format('HH:mm')} - ${end.format('HH:mm')}`;
            const participants = event.extendedProps?.participants?.length || 0;

            tableRows.push([
                event.title,
                dateStr,
                timeStr,
                participants
            ]);
        });

        autoTable(doc, {
            head: [tableColumn],
            body: tableRows,
            startY: 35,
        });

        doc.save(`Schedule_Report_${moment().format('YYYY-MM-DD')}.pdf`);
        message.success("Report downloaded successfully");

        // Log notification
        try {
            api.post('/notifications/', {
                message: "Report downloaded successfully",
                type: "report_download"
            });
            fetchNotifications(); // Refresh list
        } catch (e) {
            console.error("Failed to log notification", e);
        }
    };

    // ─────────── UI ─────────── //
    return (
        <div style={{ padding: '20px' }}>
            {/* Header Section */}
            <div
                className='dashboard-header'
                style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '15px',
                    marginBottom: '20px',
                }}
            >
                {/* Top Row: Title + Main Actions */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                    <h2 style={{ margin: 0 }}>Calendar</h2>
                    <div style={{ display: 'flex', gap: '10px' }}>
                        {hasPermission(currentUser?.permissions, 'can_create_users') && (
                            <Button
                                type="primary"
                                onClick={() => setIsInviteModalOpen(true)}
                            >
                                Invite User
                            </Button>
                        )}
                        <Button
                            onClick={generatePDF}
                            style={{ marginRight: '10px' }}
                        >
                            Download Report
                        </Button>
                        <Button
                            className="logout-btn"
                            onClick={() => {
                                localStorage.removeItem('token');
                                message.info("You have been logged out");
                                window.location.href = '/login';
                            }}
                        >
                            Logout
                        </Button>
                        <Badge count={unreadCount} offset={[-5, 5]}>
                            <Button
                                shape="circle"
                                icon={<BellOutlined />}
                                onClick={() => setIsNotificationOpen(true)}
                            />
                        </Badge>
                        <Avatar
                            style={{ backgroundColor: '#87d068', cursor: 'pointer' }}
                            icon={<UserOutlined />}
                            onClick={() => setIsProfileOpen(true)}
                        />
                    </div>
                </div>

                {/* Filter Row: Search + Filters + View Switcher */}
                <div style={{
                    display: 'flex',
                    gap: '10px',
                    alignItems: 'center',
                    background: '#f5f5f5',
                    padding: '10px',
                    borderRadius: '8px',
                    flexWrap: 'wrap'
                }}>
                    <Input.Search
                        placeholder="Search events..."
                        onSearch={(val) => setSearchQuery(val)}
                        onChange={(e) => {
                            // Optional: Real-time search if preferred, or just on Enter
                            if (e.target.value === '') setSearchQuery('');
                        }}
                        style={{ width: 250 }}
                        allowClear
                    />

                    <Select
                        placeholder="Filter by Participant"
                        style={{ width: 200 }}
                        allowClear
                        onChange={(val) => setFilterParticipant(val)}
                        onFocus={fetchUsers} // Ensure users are loaded
                        options={userOptions}
                    />

                    <DatePicker.RangePicker
                        showTime
                        onChange={(dates) => setFilterDateRange(dates)}
                        style={{ width: 320 }}
                    />

                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <span>Show Conflicts:</span>
                        <Switch
                            checked={filterConflicts}
                            onChange={(checked) => setFilterConflicts(checked)}
                        />
                    </div>

                    <Button
                        onClick={() => {
                            setSearchQuery('');
                            setFilterParticipant(null);
                            setFilterDateRange(null);
                            setFilterConflicts(false);
                            message.info("Filters reset");
                        }}
                    >
                        Reset
                    </Button>

                    <div style={{ flex: 1 }}></div>

                    <span style={{ fontWeight: 500 }}>View:</span>
                    <Select
                        value={calendarView}
                        onChange={(value) => setCalendarView(value)}
                        style={{ width: 120 }}
                    >
                        <Option value="dayGridDay">Day</Option>
                        <Option value="timeGridWeek">Week</Option>
                        <Option value="dayGridMonth">Month</Option>
                        <Option value="listYear">List</Option>
                    </Select>
                </div>
            </div>

            {/* Calendar */}
            <div className="calendar-glass-wrapper">
                <FullCalendar
                    plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin, listPlugin]}
                    initialView={calendarView}
                    events={events}
                    dateClick={onDateClick}
                    eventClick={onEventClick}
                    height="auto"
                    key={calendarView}
                    headerToolbar={{
                        left: 'prev,next today',
                        center: 'title',
                        right: 'dayGridDay,timeGridWeek,dayGridMonth,listYear'
                    }}
                    buttonText={{
                        today: 'Today',
                        month: 'Month',
                        week: 'Week',
                        day: 'Day',
                        list: 'List'
                    }}
                    dayMaxEvents={true}
                    eventDisplay="block"
                />
            </div>

            {/* ─────────── ADD EVENT MODAL ─────────── */}
            <Modal
                title={isEditMode ? "Edit Event" : "Add Event"}
                open={isEventModalOpen}
                onCancel={handleEventModalClose}
                footer={null}
            >
                <Form form={form} onFinish={onEventFinish} onFinishFailed={() => message.warning("Please fill all required fields")} layout="vertical" className="dashboard-form">
                    {formError && (
                        <div style={{ color: 'red', marginBottom: '10px' }}>{formError}</div>
                    )}
                    <Form.Item
                        label="Event Title"
                        name="title"
                        rules={[{ required: true, message: 'Please enter event title' }]}
                    >
                        <Input placeholder="Meeting with client, Team standup, etc." />
                    </Form.Item>
                    <Form.Item
                        label="Date"
                        name="date"
                        initialValue={startDate}
                        rules={[{ required: true }]}
                    >
                        <DatePicker style={{ width: '100%' }} />
                    </Form.Item>
                    <Form.Item name="participants" label="Invite Users">
                        <Select
                            mode="multiple"
                            options={userOptions}
                            placeholder="Select participants"
                            onFocus={fetchUsers}
                        />
                    </Form.Item>
                    <Form.Item label="Start Time" name="start" rules={[{ required: true }]}>
                        <TimePicker format="HH:mm" />
                    </Form.Item>
                    <Form.Item label="End Time" name="end" rules={[{ required: true }]}>
                        <TimePicker format="HH:mm" />
                    </Form.Item>
                    <Form.Item>
                        <Button type="primary" htmlType="submit" block>
                            {isEditMode ? "Update" : "Add"}
                        </Button>
                        {isEditMode && (
                            <Button
                                danger
                                block
                                style={{ marginTop: '10px' }}
                                onClick={handleDeleteEvent}
                            >
                                Delete Event
                            </Button>
                        )}
                    </Form.Item>
                </Form>
            </Modal>

            {/* ─────────── INVITE USER MODAL ─────────── */}
            <Modal
                title="Invite User"
                open={isInviteModalOpen}
                onCancel={() => setIsInviteModalOpen(false)}
                footer={null}
            >
                <Form form={inviteForm} onFinish={onInviteFinish} layout="vertical">
                    <Form.Item
                        label="Email"
                        name="email"
                        rules={[{ required: true, type: 'email' }]}
                    >
                        <Input />
                    </Form.Item>

                    <Form.Item
                        label="Role"
                        name="role"
                        rules={[{ required: true, message: 'Please select a role' }]}
                    >
                        <Select placeholder="Select role">
                            {hasPermission(currentUser?.permissions, 'can_create_users') && (
                                <Option value="user">User</Option>
                            )}
                            {hasPermission(currentUser?.permissions, 'can_manage_roles') && (
                                <Option value="admin">Admin</Option>
                            )}
                            {hasPermission(currentUser?.permissions, 'can_manage_roles') && (
                                <Option value="super_admin">Super Admin</Option>
                            )}
                        </Select>
                    </Form.Item>

                    <Form.Item>
                        <Button type="primary" htmlType="submit" block>
                            Send Invite
                        </Button>
                    </Form.Item>
                </Form>
            </Modal>
            {/* ─────────── PROFILE DRAWER ─────────── */}
            <Drawer
                title="User Profile"
                placement="right"
                onClose={() => setIsProfileOpen(false)}
                open={isProfileOpen}
            >
                {currentUser && (
                    <div className="profile-content">
                        <div style={{ textAlign: 'center', marginBottom: '20px' }}>
                            <Avatar size={64} icon={<UserOutlined />} style={{ backgroundColor: '#87d068' }} />
                            <h3>{currentUser.name}</h3>
                            <p style={{ color: 'gray' }}>{currentUser.email}</p>
                        </div>

                        <Divider />

                        <Descriptions column={1} bordered>
                            <Descriptions.Item label="Role">
                                <span style={{ textTransform: 'capitalize' }}>{currentUser.role}</span>
                            </Descriptions.Item>
                            <Descriptions.Item label="Joined">
                                {currentUser.created_at ? new Date(currentUser.created_at).toLocaleDateString() : 'N/A'}
                            </Descriptions.Item>
                        </Descriptions>

                        <Divider orientation="left">Statistics</Divider>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                            <div className="stat-card" style={{ background: '#f0f2f5', padding: '10px', borderRadius: '5px' }}>
                                <div style={{ fontSize: '24px', fontWeight: 'bold' }}>{currentUser.total_events_created || 0}</div>
                                <div style={{ fontSize: '12px', color: 'gray' }}>Events Created</div>
                            </div>
                            <div className="stat-card" style={{ background: '#f0f2f5', padding: '10px', borderRadius: '5px' }}>
                                <div style={{ fontSize: '24px', fontWeight: 'bold' }}>{currentUser.upcoming_sessions || 0}</div>
                                <div style={{ fontSize: '12px', color: 'gray' }}>Upcoming</div>
                            </div>
                            <div className="stat-card" style={{ background: '#f0f2f5', padding: '10px', borderRadius: '5px' }}>
                                <div style={{ fontSize: '24px', fontWeight: 'bold' }}>{currentUser.completed_sessions || 0}</div>
                                <div style={{ fontSize: '12px', color: 'gray' }}>Completed</div>
                            </div>
                        </div>
                    </div>
                )}
            </Drawer>

            {/* ─────────── NOTIFICATIONS DRAWER ─────────── */}
            <Drawer
                title="Notifications"
                placement="right"
                onClose={() => setIsNotificationOpen(false)}
                open={isNotificationOpen}
                width={400}
            >
                <List
                    itemLayout="horizontal"
                    dataSource={notifications}
                    renderItem={(item) => (
                        <List.Item
                            actions={[
                                !item.is_read && <a key="read" onClick={() => markAsRead(item.id)}>Mark Read</a>
                            ]}
                            style={{ background: item.is_read ? 'transparent' : '#f0faff' }}
                        >
                            <List.Item.Meta
                                avatar={<BellOutlined style={{ color: '#1890ff' }} />}
                                title={
                                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                        <span style={{ fontWeight: item.is_read ? 'normal' : 'bold' }}>
                                            {item.type.replace('_', ' ').toUpperCase()}
                                        </span>
                                        <span style={{ fontSize: '10px', color: 'gray' }}>
                                            {moment.utc(item.created_at).local().fromNow()}
                                        </span>
                                    </div>
                                }
                                description={item.message}
                            />
                        </List.Item>
                    )}
                />
            </Drawer>
        </div>
    );
};

export default Dashboard;
