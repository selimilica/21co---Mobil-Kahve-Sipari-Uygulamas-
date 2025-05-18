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
  const [allPendingOrders, setAllPendingOrders] = useState([]);

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) {
      setLoading(false);
      return;
    }

    // Tüm bekleyen siparişleri dinle
    const qAllPending = query(
      collection(db, 'orders'),
      where('status', '==', 'pending'),
      orderBy('timestamp', 'asc')
    );

    const unsubscribeAllPending = onSnapshot(qAllPending, (snapshot) => {
      console.log('OrdersScreen - Bekleyen siparişleri dinleme başladı');
      const allOrders = [];
      let userOrderPosition = -1;

      snapshot.forEach((doc) => {
        const data = doc.data();
        const orderData = {
          id: doc.id,
          ...data,
          timestamp: data.timestamp?.toDate() || null
        };
        allOrders.push(orderData);

        // Kullanıcının siparişini bul
        if (data.userId === user.uid) {
          userOrderPosition = allOrders.length - 1;
        }
      });

      console.log('OrdersScreen - Toplam bekleyen sipariş sayısı:', allOrders.length);
      console.log('OrdersScreen - Uyarı gösterilecek mi?', allOrders.length >= 10);
      
      setAllPendingOrders(allOrders);

      // Kullanıcının siparişlerini filtrele
      const userOrders = allOrders.filter(order => order.userId === user.uid);
      setOrders(userOrders.map(order => ({
        ...order,
        timestamp: order.timestamp?.toLocaleString('tr-TR') || 'Tarih yok'
      })));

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
      console.error('OrdersScreen - Bekleyen siparişleri dinlerken hata:', error);
      setLoading(false);
    });

    return () => unsubscribeAllPending();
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
      {/* Sipariş Durumu Kutusu - Her zaman görünür */}
      <View style={styles.statusContainer}>
        <Text style={styles.statusTitle}>Sipariş Durumu</Text>
        <Text style={styles.statusText}>
          Toplam Bekleyen Sipariş: {allPendingOrders.length}
        </Text>
        <Text style={styles.statusSubText}>
          Her sipariş ortalama 3-5 dakika içinde hazırlanmaktadır
        </Text>
      </View>

      {/* Yoğunluk Uyarısı */}
      {allPendingOrders.length >= 10 ? (
        <View style={styles.warningContainer}>
          <Text style={styles.warningText}>
            Şu anda yoğunluk var, bekleyen kahve sayısı {allPendingOrders.length}. Siparişiniz normalden geç gelebilir!
          </Text>
        </View>
      ) : null}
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
  statusContainer: {
    backgroundColor: '#fff',
    padding: 15,
    margin: 10,
    marginBottom: 5,
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 3,
    borderLeftWidth: 4,
    borderLeftColor: '#4CAF50',
  },
  statusTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2C3E50',
    marginBottom: 8,
  },
  statusText: {
    fontSize: 16,
    color: '#34495E',
    marginBottom: 4,
  },
  statusSubText: {
    fontSize: 14,
    color: '#7F8C8D',
    fontStyle: 'italic',
  },
  warningContainer: {
    backgroundColor: '#ffe0b2',
    padding: 15,
    borderRadius: 8,
    margin: 10,
    marginBottom: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  warningText: {
    color: '#e65100',
    fontWeight: 'bold',
    textAlign: 'center',
    fontSize: 15,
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