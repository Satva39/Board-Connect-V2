import { Route, Routes } from 'react-router-dom';
import AppLayout from '../components/AppLayout.jsx';
import ProtectedRoute from '../components/ProtectedRoute.jsx';
import HomePage from '../pages/HomePage.jsx';
import LoginPage from '../pages/LoginPage.jsx';
import RegisterPage from '../pages/RegisterPage.jsx';
import DashboardPage from '../pages/DashboardPage.jsx';
import GamesPage from '../pages/GamesPage.jsx';
import GameDetailPage from '../pages/GameDetailPage.jsx';
import CreateRoomPage from '../pages/CreateRoomPage.jsx';
import RoomPage from '../pages/RoomPage.jsx';
import JoinRoomPage from '../pages/JoinRoomPage.jsx';
import PlayPage from '../pages/PlayPage.jsx';
import HowToPlayPage from '../pages/HowToPlayPage.jsx';
import RulebookPage from '../pages/RulebookPage.jsx';
import ProfilePage from '../pages/ProfilePage.jsx';
import NotFoundPage from '../pages/NotFoundPage.jsx';

export default function App() {
  return <Routes><Route element={<AppLayout />}>
    <Route index element={<HomePage />} />
    <Route path="login" element={<LoginPage />} />
    <Route path="register" element={<RegisterPage />} />
    <Route path="games" element={<GamesPage />} />
    <Route path="games/:gameId" element={<GameDetailPage />} />
    <Route path="how-to-play" element={<HowToPlayPage />} />
    <Route path="how-to-play/:gameId" element={<RulebookPage />} />
    <Route path="dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
    <Route path="profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
    <Route path="rooms/new" element={<ProtectedRoute><CreateRoomPage /></ProtectedRoute>} />
    <Route path="rooms/:roomId" element={<ProtectedRoute><RoomPage /></ProtectedRoute>} />
    <Route path="join" element={<ProtectedRoute><JoinRoomPage /></ProtectedRoute>} />
    <Route path="play/:roomId" element={<ProtectedRoute><PlayPage /></ProtectedRoute>} />
    <Route path="*" element={<NotFoundPage />} />
  </Route></Routes>;
}
