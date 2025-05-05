import React, { useState, useEffect } from 'react';
import { collection, query, where, onSnapshot, updateDoc, doc, getDocs, orderBy, getDoc, addDoc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase/firebaseConfig';
import { useNavigate } from 'react-router-dom';
import {
  Container,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Button,
  Typography,
  Box,
  CircularProgress,
  ButtonGroup,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Snackbar,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
} from '@mui/material';
import { CheckCircle, Cancel, Logout, History, Notifications, AccessTime } from '@mui/icons-material';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase/firebaseConfig';
import { Timestamp } from 'firebase/firestore';

// Push bildirimi gönderme fonksiyonu
const sendPushNotification = async (notification) => {
  try {
    const userDoc = await getDoc(doc(db, 'users', notification.userId));
    const userData = userDoc.data();
    
    if (!userData?.pushToken) {
      console.log('Kullanıcının push token\'ı bulunamadı:', notification.userId);
      return;
    }

    const response = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: userData.pushToken,
        sound: 'default',
        title: notification.title,
        body: notification.body,
        data: { ...notification },
      }),
    });

    if (!response.ok) {
      throw new Error('Bildirim gönderilemedi');
    }

    return true;
  } catch (error) {
    console.error('Push bildirimi gönderilirken hata:', error);
    return false;
  }
};

const AdminPanel = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tabValue, setTabValue] = useState(0);
  const navigate = useNavigate();
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });
  const [notificationDialog, setNotificationDialog] = useState(false);
  const [selectedUser, setSelectedUser] = useState('');
  const [users, setUsers] = useState([]);
  const [notificationTitle, setNotificationTitle] = useState('');
  const [notificationBody, setNotificationBody] = useState('');
  const [showCustomNotificationModal, setShowCustomNotificationModal] = useState(false);
  const [customNotificationTitle, setCustomNotificationTitle] = useState('');
  const [customNotificationBody, setCustomNotificationBody] = useState('');

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) {
      setLoading(false);
      return;
    }

    let ordersQuery;
    
    if (tabValue === 0) {
      // Hazırlanması gereken siparişleri dinle (pending ve ready)
      ordersQuery = query(
        collection(db, 'orders'),
        where('status', 'in', ['pending', 'ready']),
        orderBy('timestamp', 'asc')
      );
    } else {
      // Tamamlanmış, iptal edilmiş ve gecikmiş siparişleri dinle (completed, cancelled, delayed)
      ordersQuery = query(
        collection(db, 'orders'),
        where('status', 'in', ['completed', 'cancelled', 'delayed']),
        orderBy('timestamp', 'desc')
      );
    }

    setLoading(true);
    const unsubscribeOrders = onSnapshot(ordersQuery, (snapshot) => {
      const ordersData = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        ordersData.push({
          id: doc.id,
          ...data,
          timestamp: data.timestamp?.toDate().toLocaleString('tr-TR') || 'Tarih yok'
        });
      });

      setOrders(ordersData);
      setLoading(false);
    }, (error) => {
      console.error('Siparişler yüklenirken hata:', error);
      setSnackbar({ 
        open: true, 
        message: 'Siparişler yüklenirken bir hata oluştu.', 
        severity: 'error' 
      });
      setLoading(false);
    });

    return () => unsubscribeOrders();
  }, [tabValue]);

  // Kullanıcıları yükle
  useEffect(() => {
    const fetchUsers = async () => {
      const usersRef = collection(db, 'users');
      const q = query(usersRef);
      const querySnapshot = await getDocs(q);
      const usersData = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        if (data.pushToken) { // Sadece push token'ı olan kullanıcıları göster
          usersData.push({
            id: doc.id,
            email: data.email,
            name: data.name,
            pushToken: data.pushToken
          });
        }
      });
      setUsers(usersData);
    };
    fetchUsers();
  }, []);

  const handleMarkAsReady = async (orderId) => {
    try {
      const orderRef = doc(db, 'orders', orderId);
      const orderDoc = await getDoc(orderRef);
      const orderData = orderDoc.data();

      await updateDoc(orderRef, {
        status: 'ready',
        readyTimestamp: Timestamp.now()
      });

      // Bildirimi gönder
      const user = users.find(u => u.id === orderData.userId);
      if (user?.pushToken) {
        await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Accept-encoding': 'gzip, deflate',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            to: user.pushToken,
            sound: 'default',
            title: 'Sipariş Hazır!',
            body: 'Kahveni almaya gelebilirsin ☕',
            data: { orderId, status: 'ready' },
          }),
        });

        // Bildirim geçmişini kaydet
        await addDoc(collection(db, 'notifications'), {
          userId: orderData.userId,
          orderId,
          status: 'ready',
          title: 'Sipariş Hazır!',
          body: 'Kahveni almaya gelebilirsin ☕',
          timestamp: new Date(),
          sentBy: auth.currentUser.email
        });
      }

      setSnackbar({ open: true, message: 'Sipariş hazır olarak işaretlendi', severity: 'success' });
    } catch (error) {
      console.error('Sipariş durumu güncellenirken hata:', error);
      setSnackbar({ open: true, message: 'Sipariş durumu güncellenirken bir hata oluştu', severity: 'error' });
    }
  };

  const handleMarkAsCompleted = async (orderId) => {
    try {
      const orderRef = doc(db, 'orders', orderId);
      await updateDoc(orderRef, {
        status: 'completed',
        completedAt: Timestamp.now() // Opsiyonel: Tamamlanma zamanını kaydet
      });
      setSnackbar({ open: true, message: 'Sipariş tamamlandı olarak işaretlendi', severity: 'success' });
    } catch (error) {
      console.error('Sipariş durumu güncellenirken hata:', error);
      setSnackbar({ open: true, message: 'Sipariş durumu güncellenirken bir hata oluştu', severity: 'error' });
    }
  };

  const handleCancelOrder = async (orderId) => {
    try {
      const orderRef = doc(db, 'orders', orderId);
      const orderDoc = await getDoc(orderRef);
      const orderData = orderDoc.data();

      await updateDoc(orderRef, {
        status: 'cancelled'
      });

      // Bildirimi gönder
      const user = users.find(u => u.id === orderData.userId);
      if (user?.pushToken) {
        await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Accept-encoding': 'gzip, deflate',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            to: user.pushToken,
            sound: 'default',
            title: 'Sipariş İptal Edildi',
            body: 'Üzgünüz, sipariş iptal edildi.',
            data: { orderId, status: 'cancelled' },
          }),
        });

        // Bildirim geçmişini kaydet
        await addDoc(collection(db, 'notifications'), {
          userId: orderData.userId,
          orderId,
          status: 'cancelled',
          title: 'Sipariş İptal Edildi',
          body: 'Üzgünüz, sipariş iptal edildi.',
          timestamp: new Date(),
          sentBy: auth.currentUser.email
        });
      }

      setSnackbar({ open: true, message: 'Sipariş iptal edildi', severity: 'success' });
    } catch (error) {
      console.error('Sipariş iptal edilirken hata:', error);
      setSnackbar({ open: true, message: 'Sipariş iptal edilirken bir hata oluştu', severity: 'error' });
    }
  };

  const handleMarkAsDelayed = async (orderId) => {
    try {
      const orderRef = doc(db, 'orders', orderId);
      const orderDoc = await getDoc(orderRef);
      const orderData = orderDoc.data();

      await updateDoc(orderRef, {
        status: 'delayed',
        delayedAt: Timestamp.now()
      });

      // Bildirimi gönder
      const user = users.find(u => u.id === orderData.userId);
      if (user?.pushToken) {
        await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Accept-encoding': 'gzip, deflate',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            to: user.pushToken,
            sound: 'default',
            title: 'Sipariş Gecikti',
            body: 'Siparişin biraz gecikecek, sabrın için teşekkürler.',
            data: { orderId, status: 'delayed' },
          }),
        });

        // Bildirim geçmişini kaydet
        await addDoc(collection(db, 'notifications'), {
          userId: orderData.userId,
          orderId,
          status: 'delayed',
          title: 'Sipariş Gecikti',
          body: 'Siparişin biraz gecikecek, sabrın için teşekkürler.',
          timestamp: new Date(),
          sentBy: auth.currentUser.email
        });
      }

      setSnackbar({ open: true, message: 'Sipariş gecikme durumuna alındı', severity: 'info' });
    } catch (error) {
      console.error('Sipariş durumu güncellenirken hata:', error);
      setSnackbar({ open: true, message: 'Sipariş durumu güncellenirken bir hata oluştu', severity: 'error' });
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      navigate('/');
    } catch (error) {
      console.error('Çıkış yapılırken hata:', error);
    }
  };

  const handleTabChange = (event, newValue) => {
    setTabValue(newValue);
  };

  const getStatusText = (status) => {
    switch (status) {
      case 'pending':
        return 'Hazırlanması Gerekiyor';
      case 'ready':
        return 'Hazır';
      case 'completed':
        return 'Tamamlandı';
      case 'cancelled':
        return 'İptal Edildi';
      default:
        return status;
    }
  };

  const handleSendNotification = async () => {
    if (!selectedUser || !notificationTitle || !notificationBody) {
      setSnackbar({ open: true, message: 'Lütfen tüm alanları doldurun', severity: 'error' });
      return;
    }

    setLoading(true);
    try {
      const user = users.find(u => u.id === selectedUser);
      if (!user?.pushToken) {
        throw new Error('Kullanıcının push token\'ı bulunamadı');
      }

      // Bildirimi gönder
      const response = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Accept-encoding': 'gzip, deflate',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          to: user.pushToken,
          sound: 'default',
          title: notificationTitle,
          body: notificationBody,
        }),
      });

      if (!response.ok) {
        throw new Error('Bildirim gönderilemedi');
      }

      // Bildirim geçmişini kaydet
      await addDoc(collection(db, 'notifications'), {
        userId: selectedUser,
        title: notificationTitle,
        body: notificationBody,
        type: 'manual',
        timestamp: new Date(),
        sentBy: auth.currentUser.email
      });

      setSnackbar({ open: true, message: 'Bildirim başarıyla gönderildi', severity: 'success' });
      setNotificationDialog(false);
      setNotificationTitle('');
      setNotificationBody('');
      setSelectedUser('');
    } catch (error) {
      console.error('Bildirim gönderilirken hata:', error);
      setSnackbar({ open: true, message: 'Bildirim gönderilemedi: ' + error.message, severity: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleSendCustomNotification = async () => {
    try {
      if (!customNotificationTitle || !customNotificationBody) {
        setSnackbar({ 
          open: true, 
          message: 'Lütfen başlık ve mesaj alanlarını doldurun.', 
          severity: 'error' 
        });
        return;
      }

      setLoading(true);
      // Tüm kullanıcıları al
      const usersSnapshot = await getDocs(collection(db, 'users'));
      const notifications = [];

      // Her kullanıcı için bildirim oluştur
      for (const userDoc of usersSnapshot.docs) {
        const userData = userDoc.data();
        if (userData.pushToken) {
          notifications.push({
            userId: userDoc.id,
            title: customNotificationTitle,
            body: customNotificationBody,
            timestamp: serverTimestamp(),
            type: 'custom',
            sentBy: auth.currentUser.email
          });
        }
      }

      // Bildirimleri Firestore'a kaydet
      const batch = writeBatch(db);
      notifications.forEach(notification => {
        const notificationRef = doc(collection(db, 'notifications'));
        batch.set(notificationRef, notification);
      });
      await batch.commit();

      // Bildirimleri gönder
      for (const notification of notifications) {
        await sendPushNotification(notification);
      }

      setSnackbar({ 
        open: true, 
        message: 'Bildirimler başarıyla gönderildi.', 
        severity: 'success' 
      });
      setCustomNotificationTitle('');
      setCustomNotificationBody('');
      setShowCustomNotificationModal(false);
    } catch (error) {
      console.error('Bildirim gönderilirken hata:', error);
      setSnackbar({ 
        open: true, 
        message: 'Bildirimler gönderilirken bir hata oluştu.', 
        severity: 'error' 
      });
    } finally {
      setLoading(false);
    }
  };

  const renderOrderActions = (order) => (
    <ButtonGroup>
      {order.status === 'pending' && (
        <>
          <Button
            variant="contained"
            color="primary"
            startIcon={<CheckCircle />}
            onClick={() => handleMarkAsReady(order.id)}
          >
            Hazır
          </Button>
          <Button
            variant="contained"
            color="error"
            startIcon={<Cancel />}
            onClick={() => handleCancelOrder(order.id)}
          >
            İptal
          </Button>
        </>
      )}
      {order.status === 'ready' && (
        <Button
          variant="contained"
          color="success"
          startIcon={<CheckCircle />}
          onClick={() => handleMarkAsCompleted(order.id)}
        >
          Tamamlandı
        </Button>
      )}
    </ButtonGroup>
  );

  if (loading) {
    return (
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          minHeight: '100vh',
        }}
      >
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">
          {tabValue === 0 ? 'Hazırlanması Gereken Siparişler' : 'Tüm Siparişler'}
        </Typography>
        <Box>
          <Button
            variant="outlined"
            color="primary"
            startIcon={<Notifications />}
            onClick={() => setNotificationDialog(true)}
            sx={{ mr: 2 }}
          >
            Özel Bildirim Gönder
          </Button>
          <Button
            variant="outlined"
            color="primary"
            startIcon={<History />}
            onClick={() => handleTabChange(null, tabValue === 0 ? 1 : 0)}
            sx={{ mr: 2 }}
          >
            {tabValue === 0 ? 'Tüm Siparişler' : 'Hazırlanması Gerekenler'}
          </Button>
          <Button
            variant="outlined"
            color="error"
            startIcon={<Logout />}
            onClick={handleLogout}
          >
            Çıkış Yap
          </Button>
        </Box>
      </Box>

      <Paper sx={{ p: 3 }}>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Sipariş No</TableCell>
                <TableCell>Müşteri Bilgileri</TableCell>
                <TableCell>Ürünler</TableCell>
                <TableCell>Toplam Fiyat</TableCell>
                <TableCell>Tarih</TableCell>
                <TableCell>Durum</TableCell>
                {tabValue === 0 && <TableCell>İşlemler</TableCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {orders.map((order) => (
                <TableRow key={order.id}>
                  <TableCell>{order.displayOrderCode}</TableCell>
                  <TableCell>
                    <div>E-posta: {order.userEmail || 'Bilgi Yok'}</div>
                    <div>Ad Soyad: {order.userName || 'Bilgi Yok'}</div>
                  </TableCell>
                  <TableCell>
                    {order.items?.map((item, index) => (
                      <div key={index}>
                        {item.quantity}x {item.name}
                      </div>
                    ))}
                  </TableCell>
                  <TableCell>{order.totalPrice} ₺</TableCell>
                  <TableCell>{order.timestamp}</TableCell>
                  <TableCell>{getStatusText(order.status)}</TableCell>
                  {tabValue === 0 && (
                    <TableCell>
                      {renderOrderActions(order)}
                    </TableCell>
                  )}
                </TableRow>
              ))}
              {orders.length === 0 && (
                <TableRow>
                  <TableCell colSpan={tabValue === 0 ? 7 : 6} align="center">
                    {tabValue === 0 ? 'Hazırlanması gereken sipariş bulunmuyor' : 'Tamamlanmış veya iptal edilmiş sipariş bulunmuyor'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      {/* Bildirim Dialog */}
      <Dialog open={notificationDialog} onClose={() => setNotificationDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Özel Bildirim Gönder</DialogTitle>
        <DialogContent>
          <FormControl fullWidth sx={{ mt: 2 }}>
            <InputLabel>Kullanıcı</InputLabel>
            <Select
              value={selectedUser}
              onChange={(e) => setSelectedUser(e.target.value)}
              label="Kullanıcı"
            >
              {users.map((user) => (
                <MenuItem key={user.id} value={user.id}>
                  {user.name || user.email}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <TextField
            fullWidth
            label="Bildirim Başlığı"
            value={notificationTitle}
            onChange={(e) => setNotificationTitle(e.target.value)}
            margin="normal"
          />
          <TextField
            fullWidth
            label="Bildirim Mesajı"
            value={notificationBody}
            onChange={(e) => setNotificationBody(e.target.value)}
            margin="normal"
            multiline
            rows={3}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setNotificationDialog(false)}>İptal</Button>
          <Button 
            onClick={handleSendNotification} 
            variant="contained" 
            disabled={loading}
            startIcon={loading ? <CircularProgress size={20} /> : <Notifications />}
          >
            Gönder
          </Button>
        </DialogActions>
      </Dialog>

      {/* Özel Bildirim Dialog */}
      <Dialog 
        open={showCustomNotificationModal} 
        onClose={() => setShowCustomNotificationModal(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>Özel Bildirim Gönder</DialogTitle>
        <DialogContent>
          <TextField
            fullWidth
            label="Bildirim Başlığı"
            value={customNotificationTitle}
            onChange={(e) => setCustomNotificationTitle(e.target.value)}
            margin="normal"
          />
          <TextField
            fullWidth
            label="Bildirim Mesajı"
            value={customNotificationBody}
            onChange={(e) => setCustomNotificationBody(e.target.value)}
            margin="normal"
            multiline
            rows={4}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowCustomNotificationModal(false)}>
            İptal
          </Button>
          <Button 
            onClick={handleSendCustomNotification}
            variant="contained"
            disabled={loading}
            startIcon={loading ? <CircularProgress size={20} /> : <Notifications />}
          >
            Gönder
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={6000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
      >
        <Alert severity={snackbar.severity} onClose={() => setSnackbar({ ...snackbar, open: false })}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Container>
  );
};

export default AdminPanel; 