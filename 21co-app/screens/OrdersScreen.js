import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator } from 'react-native';
import { collection, query, where, orderBy, onSnapshot } from 'firebase/firestore';
import { db } from '../src/firebase/firebaseConfig';
import { auth } from '../src/firebase/firebaseConfig';
import OrderCard from '../components/OrderCard';

const OrdersScreen = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [queueInfo, setQueueInfo] = useState(null);

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) {
      setLoading(false);
      return;
    }

    // Bekleyen siparişleri dinle
    const q = query(
      collection(db, 'orders'),
      where('userId', '==', user.uid),
      where('status', '==', 'pending'),
      orderBy('timestamp', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const ordersData = [];
      let userOrderPosition = -1;

      snapshot.forEach((doc) => {
        const data = doc.data();
        ordersData.push({
          id: doc.id,
          ...data,
          timestamp: data.timestamp?.toDate().toLocaleString('tr-TR') || 'Tarih yok'
        });
      });

      // Kullanıcının siparişini bul
      const userOrder = ordersData.find(order => order.userId === user.uid);
      if (userOrder) {
        userOrderPosition = ordersData.findIndex(order => order.id === userOrder.id);
      }

      setOrders(ordersData);

      // Kuyruk bilgilerini hesapla
      if (userOrderPosition !== -1) {
        const waitTimeSeconds = userOrderPosition * 30; // Her sipariş için 30 saniye
        const minutes = Math.floor(waitTimeSeconds / 60);
        const seconds = waitTimeSeconds % 60;

        setQueueInfo({
          position: userOrderPosition,
          waitTime: {
            minutes,
            seconds
          }
        });
      } else {
        setQueueInfo(null);
      }

      setLoading(false);
    }, (error) => {
      console.error('Siparişler dinlenirken hata:', error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const renderQueueInfo = () => {
    if (!queueInfo) return null;

    if (queueInfo.position === 0) {
      return (
        <View style={styles.queueInfoContainer}>
          <Text style={styles.queueInfoText}>Siparişin hazırlanıyor</Text>
        </View>
      );
    }

    return (
      <View style={styles.queueInfoContainer}>
        <Text style={styles.queueInfoText}>
          Senden önce {queueInfo.position} kahve var
        </Text>
        <Text style={styles.queueInfoText}>
          Tahmini bekleme süresi: {queueInfo.waitTime.minutes} dakika {queueInfo.waitTime.seconds} saniye
        </Text>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {renderQueueInfo()}
      {loading ? (
        <ActivityIndicator size="large" color="#FF6B6B" />
      ) : orders.length > 0 ? (
        <FlatList
          data={orders}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <OrderCard order={item} />}
          contentContainerStyle={styles.ordersList}
        />
      ) : (
        <Text style={styles.noOrders}>Aktif siparişiniz bulunmuyor.</Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  queueInfoContainer: {
    backgroundColor: '#FFFFFF',
    padding: 15,
    margin: 10,
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1.5,
    elevation: 2,
  },
  queueInfoText: {
    fontSize: 16,
    color: '#2C3E50',
    marginBottom: 5,
  },
  ordersList: {
    padding: 10,
  },
  noOrders: {
    textAlign: 'center',
    color: '#7F8C8D',
    fontSize: 16,
    marginTop: 20,
  },
});

export default OrdersScreen; 