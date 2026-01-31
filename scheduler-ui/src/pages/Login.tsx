import { useState } from 'react';
import { Form, Input, Button, Spin, Card, App } from 'antd';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import './Login.css'; // 👈 Add custom CSS for styling

const Login = () => {
    const { message } = App.useApp();
    const navigate = useNavigate();
    const [loading, setLoading] = useState(false);

    const onFinish = async (values: any) => {
        const hideLoading = message.loading("Logging in...", 0); // 0 means it won't auto-dismiss
        try {
            setLoading(true);
            console.log("Logging in with values:", values);
            const params = new URLSearchParams();
            params.append('username', values.username);
            params.append('password', values.password);

            const res = await axios.post('http://localhost:8000/users/login', params, {
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                },
            });

            localStorage.setItem('token', res.data.access_token);
            hideLoading();
            message.success('Login successful');
            navigate('/');
        } catch (err: any) {
            hideLoading();
            if (err.response && (err.response.status === 400 || err.response.status === 401)) {
                message.error('Invalid email or password');
            } else {
                message.error('Login failed. Try again');
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="login-container">
            {loading && (
                <div className="spinner-overlay">
                    <Spin
                        indicator={
                            <img
                                src="/images/reva-spinner.webp"
                                alt="Loading..."
                                className="reva-spinner"
                                style={{ width: '150px', height: '150px' }}
                            />
                        }
                    />
                </div>
            )}

            <Card className="login-card" bordered={false}>
                <h2 className="login-title">REVA Academy for Corporate Excellence</h2>
                <Form onFinish={onFinish} layout="vertical">
                    <Form.Item
                        label={<span className="form-label">Email</span>}
                        name="username"
                        rules={[{ required: true, message: 'Please enter your email' }]}
                    >
                        <Input placeholder="Enter email" />
                    </Form.Item>

                    <Form.Item
                        label={<span className="form-label">Password</span>}
                        name="password"
                        rules={[{ required: true, message: 'Please enter your password' }]}
                    >
                        <Input.Password placeholder="Enter password" />
                    </Form.Item>

                    <Form.Item>
                        <Button type="primary" htmlType="submit" block>
                            Login
                        </Button>
                    </Form.Item>

                    <div style={{ textAlign: 'center', marginTop: '10px' }}>
                        <a href="/forgot-password" style={{ color: '#fff' }}>Forgot Password?</a>
                    </div>
                </Form>
            </Card>
        </div>
    );
};

export default Login;
