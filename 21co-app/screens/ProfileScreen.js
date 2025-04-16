import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator } from 'react-native';
import { auth, db } from '../src/firebase/firebaseConfig';
import { collection, query, where, orderBy, onSnapshot } from 'firebase/firestore';
import OrderCard from '../components/OrderCard';

const ProfileScreen = () => {
  const [pendingOrders, setPendingOrders] = useState([]);
  const [completedOrders, setCompletedOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) {
      setLoading(false);
      return;
    }

    // Tüm bekleyen siparişleri dinle
    const pendingOrdersQuery = query(
      collection(db, 'orders'),
      where('status', '==', 'pending'),
      orderBy('timestamp', 'asc')
    );

    // Kullanıcının tamamlanmış siparişlerini dinle
    const completedOrdersQuery = query(
      collection(db, 'orders'),
      where('userId', '==', user.uid),
      where('status', 'in', ['completed', 'cancelled', 'ready']),
      orderBy('timestamp', 'desc')
    );

    // Bekleyen siparişleri dinle
    const unsubscribePending = onSnapshot(pendingOrdersQuery, (snapshot) => {
      console.log('Bekleyen siparişler güncellendi:', snapshot.size, 'sipariş');
      
      const allPendingOrders = [];
      let userOrderPosition = -1;
      let userOrder = null;

      snapshot.forEach((doc) => {
        const data = doc.data();
        console.log('Sipariş detayı:', {
          id: doc.id,
          userId: data.userId,
          status: data.status,
          timestamp: data.timestamp?.toDate()
        });

        const orderData = {
          id: doc.id,
          ...data,
          timestamp: data.timestamp?.toDate() || null
        };

        allPendingOrders.push(orderData);

        // Kullanıcının siparişini bul
        if (data.userId === user.uid) {
          console.log('Kullanıcının siparişi bulundu:', doc.id);
          userOrder = orderData;
          userOrderPosition = allPendingOrders.length - 1;
        }
      });

      console.log('Toplam bekleyen sipariş:', allPendingOrders.length);
      console.log('Kullanıcı sipariş pozisyonu:', userOrderPosition);

      // Kullanıcının bekleyen siparişi varsa, kuyruk bilgilerini hesapla
      if (userOrder) {
        const waitTimeSeconds = (userOrderPosition + 1) * 30;
        const minutes = Math.floor(waitTimeSeconds / 60);
        const seconds = waitTimeSeconds % 60;
        
        userOrder.queuePosition = userOrderPosition + 1;
        userOrder.estimatedWaitTime = `${minutes} dk ${seconds} sn`;
        userOrder.timestamp = userOrder.timestamp?.toLocaleString('tr-TR') || 'Tarih yok';
        
        console.log('Kullanıcı siparişi güncellendi:', {
          queuePosition: userOrder.queuePosition,
          estimatedWaitTime: userOrder.estimatedWaitTime
        });
        
        setPendingOrders([userOrder]);
      } else {
        console.log('Kullanıcının bekleyen siparişi yok');
        setPendingOrders([]);
      }
    }, (error) => {
      console.error('Bekleyen siparişler yüklenirken hata:', error);
      setError('Siparişler yüklenirken bir hata oluştu.');
      setLoading(false);
    });

    // Tamamlanmış siparişleri dinle
    const unsubscribeCompleted = onSnapshot(completedOrdersQuery, (snapshot) => {
      console.log('Tamamlanmış siparişler güncellendi:', snapshot.size, 'sipariş');
      
      const completed = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        console.log('Tamamlanmış sipariş detayı:', {
          id: doc.id,
          status: data.status,
          timestamp: data.timestamp?.toDate(),
          userId: data.userId
        });
        
        completed.push({
          id: doc.id,
          ...data,
          timestamp: data.timestamp?.toDate().toLocaleString('tr-TR') || 'Tarih yok'
        });
      });
      console.log('Tamamlanmış siparişler listesi:', completed);
      setCompletedOrders(completed);
      setLoading(false);
    }, (error) => {
      console.error('Tamamlanmış siparişler yüklenirken hata:', error);
      setError('Siparişler yüklenirken bir hata oluştu.');
      setLoading(false);
    });

    return () => {
      unsubscribePending();
      unsubscribeCompleted();
    };
  }, []);

  const renderOrderSection = (title, orders, emptyMessage) => (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {orders.length > 0 ? (
        <FlatList
          data={orders}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <OrderCard
              order={item}
              queuePosition={item.queuePosition}
              estimatedWaitTime={item.estimatedWaitTime}
            />
          )}
          contentContainerStyle={styles.ordersList}
        />
      ) : (
        <Text style={styles.emptyMessage}>{emptyMessage}</Text>
      )}
    </View>
  );

  if (loading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#FF6B6B" />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>{error}</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {renderOrderSection(
        'Bekleyen Siparişler',
        pendingOrders,
        'Bekleyen siparişin bulunmamaktadır.'
      )}
      {renderOrderSection(
        'Geçmiş Siparişler',
        completedOrders,
        'Geçmiş siparişin bulunmamaktadır.'
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2C3E50',
    padding: 15,
    backgroundColor: '#FFFFFF',
    marginBottom: 10,
  },
  ordersList: {
    padding: 10,
  },
  emptyMessage: {
    textAlign: 'center',
    color: '#7F8C8D',
    fontSize: 16,
    padding: 20,
    backgroundColor: '#FFFFFF',
    marginHorizontal: 10,
    borderRadius: 8,
  },
  errorText: {
    textAlign: 'center',
    color: '#E74C3C',
    fontSize: 16,
    padding: 20,
  },
});

export default ProfileScreen;