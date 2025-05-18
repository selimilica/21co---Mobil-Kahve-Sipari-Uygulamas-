import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Alert,
  ActivityIndicator,
  FlatList,
  TextInput
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch } from 'react-redux';
import { signOut, updateProfile } from 'firebase/auth';
import { auth, db } from '../firebase/firebaseConfig';
import { doc, getDoc, collection, query, where, orderBy, onSnapshot, updateDoc, Timestamp } from 'firebase/firestore';

const ProfileScreen = ({ navigation }) => {
  const [profileImage, setProfileImage] = useState(require('../../assets/profile-placeholder.png'));
  const [userData, setUserData] = useState(null);
  const [editMode, setEditMode] = useState(false);
  const [formData, setFormData] = useState({ name: '', phone: '' });
  const [updating, setUpdating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [orderHistory, setOrderHistory] = useState([]);
  const [pendingOrders, setPendingOrders] = useState([]);
  const [completedOrders, setCompletedOrders] = useState([]);
  const [showCompletedOrders, setShowCompletedOrders] = useState(false);
  const [userOrdersLoaded, setUserOrdersLoaded] = useState(false);
  const [pendingOrdersFromQuery, setPendingOrdersFromQuery] = useState([]);
  const dispatch = useDispatch();

  useEffect(() => {
    const fetchUserData = async () => {
      try {
        setLoading(true);
        const currentUser = auth.currentUser;
        if (currentUser) {
          const userDocRef = doc(db, "users", currentUser.uid);
          const userDoc = await getDoc(userDocRef);
          if (userDoc.exists()) {
            const data = userDoc.data();
            setUserData(data);
            setFormData({ name: data.name || '', phone: data.phone || '' });
            if (data.profilePhoto) {
              setProfileImage({ uri: data.profilePhoto });
            }
          } else {
            setUserData({ name: currentUser.displayName||'Kullanıcı', email: currentUser.email, phone: '' });
            setFormData({ name: currentUser.displayName||'', phone: '' });
          }
          
          // Sipariş geçmişini gerçek zamanlı dinle
          const ordersRef = collection(db, 'orders');
          const q = query(
            ordersRef, 
            where('userId', '==', currentUser.uid),
            orderBy('timestamp', 'desc')
          );
          
          const unsubscribe = onSnapshot(q, (querySnapshot) => {
            const orders = [];
            const pending = [];
            const completed = [];
            
            querySnapshot.forEach((doc) => {
              const orderData = doc.data();
              
              // Firestore timestamp'i JavaScript tarihine dönüştür
              let orderDate = "Tarih yok";
              if (orderData.timestamp) {
                const date = orderData.timestamp.toDate();
                orderDate = date.toLocaleDateString('tr-TR', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit'
                });
              }
              
              const orderItem = {
                id: doc.id,
                displayId: orderData.displayOrderCode || doc.id,
                date: orderDate,
                total: orderData.totalPrice || 0,
                status: orderData.status || 'pending',
                items: orderData.items || [],
                timestamp: orderData.timestamp
              };
              
              orders.push(orderItem);
              
              // Siparişleri durumlarına göre ayır
              if (orderData.status === 'pending' || orderData.status === 'ready') {
                pending.push(orderItem);

                // Eğer sipariş hazırsa ve 60 dakika geçmişse otomatik completed yap
                if (orderData.status === 'ready' && orderData.readyAt) {
                  const readyTime = orderData.readyAt.toDate();
                  const now = new Date();
                  const diffMinutes = (now - readyTime) / 1000 / 60;
                  
                  if (diffMinutes > 60 && !orderData.autoCompleted) {
                    updateDoc(doc.ref, {
                      status: 'completed',
                      completedAt: Timestamp.now(),
                      autoCompleted: true
                    }).then(() => {
                      console.log(`Sipariş otomatik tamamlandı (60 dk): ${doc.id}`);
                    }).catch(error => {
                      console.error('Otomatik tamamlama hatası:', error);
                    });
                  }
                }
              } else if (orderData.status === 'completed' || orderData.status === 'cancelled') {
                completed.push(orderItem);
              }
            });
            
            setOrderHistory(orders);
            setPendingOrdersFromQuery(pending);
            setCompletedOrders(completed);
            setUserOrdersLoaded(true);
            console.log("Sipariş geçmişi yüklendi, sipariş sayısı:", orders.length);
          });

          // Component unmount olduğunda listener'ı temizle
          return () => unsubscribe();
        }
      } catch (error) {
        console.error("Kullanıcı verisi alınamadı:", error);
      } finally {
        setLoading(false);
      }
    };
    
    fetchUserData();
  }, []);

  // Tüm bekleyen siparişler içinde kullanıcının konumunu ve tahmini bekleme süresini hesapla
  useEffect(() => {
    // Kullanıcının siparişleri yüklenmeden işlem yapma
    if (!userOrdersLoaded) return;
    
    // Kullanıcının bekleyen ve hazır siparişleri
    const userActiveOrders = pendingOrdersFromQuery;
    
    console.log("Kullanıcının aktif siparişleri:", userActiveOrders.length);
    
    // Eğer kullanıcının aktif siparişi yoksa, boş liste ve işlemi bitir
    if (userActiveOrders.length === 0) {
      setPendingOrders([]);
      return;
    }

    // Sadece bekleyen (pending) siparişler için kuyruk bilgisi hesapla
    const userPendingOrders = userActiveOrders.filter(
      order => order.status === 'pending'
    );

    // Hazır (ready) siparişleri ayrıca işaretliyoruz
    const userReadyOrders = userActiveOrders.filter(
      order => order.status === 'ready'
    ).map(order => ({
      ...order,
      queuePosition: null,
      estimatedWaitTime: null
    }));

    const user = auth.currentUser;
    if (!user) return;

    // Eğer bekleyen sipariş yoksa kuyruk hesaplamaya gerek yok
    if (userPendingOrders.length === 0) {
      setPendingOrders([...userReadyOrders]);
      return;
    }

    const pendingQueueQuery = query(
      collection(db, 'orders'),
      where('status', '==', 'pending'),
      orderBy('timestamp', 'asc')
    );

    const unsubscribeQueue = onSnapshot(pendingQueueQuery, (snapshot) => {
      const allPending = [];
      let userPositions = new Map(); // Kullanıcının tüm siparişlerinin pozisyonlarını tutacak
      
      console.log("Tüm bekleyen siparişler toplam:", snapshot.size);
      
      // forEach ile index gelmiyor, manuel index oluştur
      let manualIndex = 0;
      snapshot.forEach((doc) => {
        const data = doc.data();
        console.log(`Sipariş inceleniyor [${manualIndex}]: ${doc.id}, userId: ${data.userId}`);
        allPending.push({ id: doc.id, ...data });
        if (data.userId === user.uid) {
          userPositions.set(doc.id, manualIndex);
          console.log("Kullanıcının siparişi bulundu, pozisyon:", manualIndex);
        }
        manualIndex++;
      });

      if (userPositions.size > 0) {
        // Kullanıcının tüm bekleyen siparişlerini işle
        const userOrders = [];
        
        userPositions.forEach((position, orderId) => {
          // 1-index pozisyon (1. sıradan başlar)
          const queuePosition = position + 1;
          // Önceki sipariş sayısına göre bekleme süresi (30 sn her siparişte)
          const waitTimeSec = (queuePosition - 1) * 30;
          const minutes = Math.floor(waitTimeSec / 60);
          const seconds = waitTimeSec % 60;
          
          // Firestore'dan gelen kullanıcıya ait sipariş
          const firestoreOrder = allPending[position];
          
          // Kullanıcının kendi veritabanından çektiği sipariş (UI bilgileri var)
          const userLocalOrder = pendingOrdersFromQuery.find(
            o => o.id === firestoreOrder.id
          ) || firestoreOrder;
          
          const userOrder = {
            ...userLocalOrder,
            queuePosition,
            estimatedWaitTime: `${minutes} dk ${seconds} sn`
          };
          
          console.log("Kullanıcının siparişi bilgileri:", {
            id: userOrder.id,
            position: queuePosition,
            estimatedWaitTime: userOrder.estimatedWaitTime
          });
          
          userOrders.push(userOrder);
        });
        
        // Hem bekleyen hem de hazır siparişleri birleştir
        setPendingOrders([...userOrders, ...userReadyOrders]);
      } else {
        console.log("Kullanıcının bekleyen siparişi bulunamadı");
        // Hazır siparişler varsa onları göster
        setPendingOrders([...userReadyOrders]);
      }
    }, (err) => {
      console.error('Kuyruk siparişleri dinlenirken hata:', err);
    });

    return () => unsubscribeQueue();
  }, [userOrdersLoaded, pendingOrdersFromQuery]);

  const handleUpdateProfile = async () => {
    if (!formData.name.trim()) {
      return Alert.alert('Hata','İsim alanı boş olamaz.');
    }
    setUpdating(true);
    try {
      const user = auth.currentUser;
      const userRef = doc(db,'users', user.uid);
      await updateDoc(userRef, { name: formData.name.trim(), phone: formData.phone.trim(), updatedAt: new Date() });
      await updateProfile(user, { displayName: formData.name.trim() });
      setEditMode(false);
      Alert.alert('Başarılı','Bilgiler güncellendi.');
    } catch (err) {
      console.error(err);
      Alert.alert('Hata','Güncelleme sırasında bir hata oluştu.');
    } finally {
      setUpdating(false);
    }
  };

  const handleLogout = async () => {
    try {
      setLoading(true);
      
      // Çıkış işlemi - navigasyon uygulamanın başka bir yerinde Firebase auth değişikliklerine
      // tepki veren bir listener tarafından ele alınmalı
      await signOut(auth);
      console.log("Çıkış işlemi başarılı");
      
      // Loading state'i temizle ve navigasyon yapmayı bırak
      setLoading(false);
      
      // Not: Firebase Auth'daki değişiklik, uygulamanın başındaki bir Auth listener 
      // tarafından algılanacak ve otomatik olarak Login ekranına yönlendirilecek
      
    } catch (error) {
      Alert.alert('Çıkış Hatası', 'Çıkış yapılırken bir hata oluştu. Lütfen tekrar deneyin.');
      console.error("Çıkış hatası:", error);
      setLoading(false);
    }
  };

  const pickImage = async () => {
    // Kamera iznini kontrol et
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    
    if (status !== 'granted') {
      Alert.alert('İzin Gerekli', 'Fotoğraflarınıza erişmek için izin gereklidir.');
      return;
    }

    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
    });

    if (!result.canceled) {
      try {
        const newImageUri = result.assets[0].uri;
        setProfileImage({ uri: newImageUri });
        
        // Profil fotoğrafını Firestore'da güncellemek için burada ek işlemler yapılabilir
        // Bu örnekte sadece yerel state'i güncelliyoruz
        
      } catch (error) {
        console.error("Profil fotoğrafı güncellenirken hata:", error);
        Alert.alert("Hata", "Profil fotoğrafı güncellenirken bir hata oluştu.");
      }
    }
  };

  const handleReorder = (order) => {
    // Sepeti temizle
    dispatch({ type: 'CLEAR_CART' });
    
    // Siparişteki tüm ürünleri sepete ekle
    order.items.forEach(item => {
      // Ürün adına göre doğru resmi seç
      let imageSource;
      const lowerCaseName = item.name.toLowerCase();
      
      if (lowerCaseName.includes('türk')) {
        imageSource = require('../../assets/turkish coffe.jpeg');
      } else if (lowerCaseName.includes('espresso')) {
        imageSource = require('../../assets/espresso.jpeg');
      } else if (lowerCaseName.includes('latte')) {
        imageSource = require('../../assets/latte.jpeg');
      } else if (lowerCaseName.includes('americano')) {
        imageSource = require('../../assets/americano.jpg');
      } else {
        // Varsayılan logo
        imageSource = require('../../assets/logo.png');
      }
      
      // Ürünleri sepete ekle
      const coffeeItem = {
        id: `product-${item.name.replace(/\s+/g, '-').toLowerCase()}`,
        name: item.name,
        price: item.price,
        description: `${item.name} açıklaması.`,
        image: imageSource,
        quantity: item.quantity
      };
      
      // Doğrudan ürünü ekle
      dispatch({ 
        type: 'ADD_ITEM_WITH_QUANTITY', 
        payload: coffeeItem
      });
    });
    
    // Kullanıcıya bildirim göster
    Alert.alert('Sepete Eklendi', 'Önceki siparişiniz sepete eklendi.', [
      {
        text: 'Sepete Git',
        onPress: () => navigation.navigate('Main')
      },
      {
        text: 'Tamam',
        style: 'cancel'
      }
    ]);
  };

  const handlePickupOrder = async (orderId) => {
    try {
      const orderRef = doc(db, 'orders', orderId);
      await updateDoc(orderRef, {
        status: 'completed',
        completedAt: Timestamp.now()
      });
      Alert.alert('Başarılı', 'Siparişinizi aldığınızı onayladınız.');
    } catch (error) {
      console.error('Sipariş durumu güncellenirken hata:', error);
      Alert.alert('Hata', 'Sipariş durumu güncellenirken bir hata oluştu.');
    }
  };

  // Sipariş geçmişi görüntüleme fonksiyonu
  const toggleCompletedOrders = () => {
    setShowCompletedOrders(!showCompletedOrders);
  };

  // Sipariş öğesi render fonksiyonu
  const renderOrderItem = ({ item }) => {
    const isReady = item.status === 'ready';
    const isPending = item.status === 'pending';
    
    // Debug için konsola yazdırma
    console.log("Sipariş bilgileri:", {
      id: item.id,
      status: item.status,
      queuePosition: item.queuePosition,
      estimatedWaitTime: item.estimatedWaitTime
    });
    
    return (
      <View style={styles.orderItem}>
        <View style={styles.orderHeader}>
          <Text style={styles.orderNumber}>Sipariş #{item.displayId}</Text>
          <Text style={styles.orderDate}>{item.date}</Text>
        </View>
        <View style={styles.orderDetails}>
          <Text style={styles.orderTotal}>Toplam: {item.total} TL</Text>
          <View style={styles.statusContainer}>
            <Text style={[
              styles.orderStatus,
              isReady && styles.readyStatus,
              isPending && styles.pendingStatus
            ]}>
              Durum: {
                item.status === 'pending' ? 'Hazırlanıyor' : 
                item.status === 'ready' ? 'Hazır' :
                item.status === 'cancelled' ? 'İptal Edildi' : 'Tamamlandı'
              }
            </Text>
            {isReady && (
              <View style={styles.readyBadge}>
                <Ionicons name="checkmark-circle" size={20} color="#27AE60" />
                <Text style={styles.readyText}>Siparişin hazır!</Text>
              </View>
            )}
          </View>
          {isReady && (
            <TouchableOpacity 
              style={styles.pickupButton}
              onPress={() => handlePickupOrder(item.id)}
            >
              <Text style={styles.pickupButtonText}>Siparişimi Aldım</Text>
            </TouchableOpacity>
          )}
          {/* Bekleyen sipariş için sıra pozisyonu ve tahmini bekleme süresi */}
          {isPending && item.queuePosition && item.estimatedWaitTime && (
            <View style={styles.queueInfo}>
              <Text style={styles.queueText}>Sıradaki konum: {item.queuePosition}</Text>
              <Text style={styles.queueText}>Tahmini bekleme: {item.estimatedWaitTime}</Text>
            </View>
          )}
        </View>
      </View>
    );
  };

  return (
    <ScrollView style={styles.container}>
      {loading ? (
        <View style={styles.loadingContainer}><ActivityIndicator size="large" color="#2C3E50"/></View>
      ) : (
        editMode ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Profil Bilgilerini Düzenle</Text>
            <TextInput style={styles.input} value={formData.name} onChangeText={t=>setFormData({...formData,name:t})} placeholder="İsim Soyisim"/>
            <TextInput style={styles.input} value={formData.phone} onChangeText={t=>setFormData({...formData,phone:t})} placeholder="Telefon" keyboardType="phone-pad"/>
            <TextInput style={[styles.input,styles.disabledInput]} value={userData?.email||''} editable={false}/>
            <View style={styles.buttonRow}>
              <TouchableOpacity style={[styles.button,styles.cancelButton]} onPress={()=>setEditMode(false)} disabled={updating}><Text style={styles.buttonText}>İptal</Text></TouchableOpacity>
              <TouchableOpacity style={[styles.button,styles.saveButton]} onPress={handleUpdateProfile} disabled={updating}>{updating?<ActivityIndicator color="white"/>:<Text style={styles.buttonText}>Kaydet</Text>}</TouchableOpacity>
            </View>
          </View>
        ) : (
          <>
            <View style={styles.header}>
              <TouchableOpacity onPress={pickImage}>
                <Image 
                  source={profileImage} 
                  style={styles.headerLogo}
                  resizeMode="cover"
                />
              </TouchableOpacity>
              <View style={styles.userInfo}>
                <Text style={styles.name}>{userData?.name || 'Kullanıcı'}</Text>
                <Text style={styles.email}>{userData?.email || ''}</Text>
              </View>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Hesap Bilgileri</Text>
              <View style={styles.accountInfoItem}>
                <Text style={styles.accountInfoLabel}>Ad Soyad:</Text>
                <Text style={styles.accountInfoValue}>{userData?.name || 'Kullanıcı'}</Text>
              </View>
              <View style={styles.accountInfoItem}>
                <Text style={styles.accountInfoLabel}>E-posta:</Text>
                <Text style={styles.accountInfoValue}>{userData?.email || ''}</Text>
              </View>
              <View style={styles.accountInfoItem}>
                <Text style={styles.accountInfoLabel}>Telefon:</Text>
                <Text style={styles.accountInfoValue}>{userData?.phone || 'Belirtilmemiş'}</Text>
              </View>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Siparişlerim</Text>
              {pendingOrders.length === 0 ? (
                <Text style={styles.emptyText}>Aktif siparişiniz bulunmuyor.</Text>
              ) : (
                <FlatList
                  data={pendingOrders}
                  renderItem={renderOrderItem}
                  keyExtractor={(item) => item.id}
                  scrollEnabled={false}
                />
              )}
            </View>

            <TouchableOpacity 
              style={styles.showOrdersButton}
              onPress={toggleCompletedOrders}
            >
              <Text style={styles.showOrdersButtonText}>Eski Siparişleri Göster</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.editProfileButton} onPress={()=>setEditMode(true)}>
              <Text style={styles.editProfileButtonText}>Profil Bilgilerini Değiştir</Text>
            </TouchableOpacity>

            {showCompletedOrders && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Eski Siparişlerim</Text>
                {completedOrders.length === 0 ? (
                  <Text style={styles.emptyText}>Eski siparişiniz bulunmuyor.</Text>
                ) : (
                  <FlatList
                    data={completedOrders}
                    renderItem={renderOrderItem}
                    keyExtractor={(item) => item.id}
                    scrollEnabled={false}
                  />
                )}
              </View>
            )}

            <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
              <Text style={styles.logoutButtonText}>Çıkış Yap</Text>
            </TouchableOpacity>
          </>
        )
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
    paddingTop: 30,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  headerLogo: {
    width: 80,
    height: 80,
    marginRight: 15,
    borderRadius: 40,
  },
  userInfo: {
    flex: 1,
  },
  name: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2C3E50',
    marginBottom: 5,
  },
  email: {
    fontSize: 16,
    color: '#7F8C8D',
  },
  section: {
    backgroundColor: '#FFFFFF',
    marginTop: 20,
    padding: 15,
    marginHorizontal: 10,
    borderRadius: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#2C3E50',
    marginBottom: 15,
  },
  accountInfoItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  accountInfoLabel: {
    fontSize: 16,
    color: '#7F8C8D',
  },
  accountInfoValue: {
    fontSize: 16,
    color: '#2C3E50',
    fontWeight: '500',
  },
  orderItem: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 15,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1.5,
    elevation: 2,
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  orderNumber: {
    fontWeight: 'bold',
    fontSize: 16,
    color: '#2C3E50',
  },
  orderDate: {
    color: '#7F8C8D',
    fontSize: 14,
  },
  orderDetails: {
    marginBottom: 8,
  },
  orderTotal: {
    fontSize: 15,
    marginBottom: 4,
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  orderStatus: {
    fontSize: 15,
    color: '#2C3E50',
  },
  readyStatus: {
    color: '#27AE60',
    fontWeight: 'bold',
  },
  readyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F6EF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  readyText: {
    color: '#27AE60',
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 4,
  },
  reorderButton: {
    backgroundColor: '#3498DB',
    borderRadius: 4,
    padding: 8,
    alignItems: 'center',
    marginTop: 8,
  },
  reorderButtonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  showOrdersButton: {
    backgroundColor: '#2C3E50',
    borderRadius: 4,
    padding: 12,
    alignItems: 'center',
    margin: 15,
  },
  showOrdersButtonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  emptyText: {
    textAlign: 'center',
    color: '#7F8C8D',
    marginVertical: 15,
  },
  logoutButton: {
    backgroundColor: '#E74C3C',
    margin: 20,
    padding: 15,
    borderRadius: 8,
    alignItems: 'center',
  },
  logoutButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 50,
  },
  pendingStatus: {
    color: '#F39C12',
  },
  pickupButton: {
    backgroundColor: '#27AE60',
    borderRadius: 4,
    padding: 8,
    alignItems: 'center',
    marginTop: 8,
  },
  pickupButtonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  editProfileButton: {
    backgroundColor: '#2C3E50',
    borderRadius: 4,
    padding: 12,
    alignItems: 'center',
    margin: 15,
  },
  editProfileButtonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 4,
    padding: 10,
    marginBottom: 10,
  },
  disabledInput: {
    backgroundColor: '#F0F0F0',
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  button: {
    backgroundColor: '#2C3E50',
    borderRadius: 4,
    padding: 12,
    alignItems: 'center',
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  cancelButton: {
    backgroundColor: '#E74C3C',
  },
  saveButton: {
    backgroundColor: '#27AE60',
  },
  queueInfo: {
    marginTop: 10,
    padding: 10,
    backgroundColor: '#F8F9FA',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E1E8ED',
    marginTop: 8,
  },
  queueText: {
    color: '#2C3E50',
    fontSize: 15,
    fontWeight: '500',
    marginBottom: 4,
  },
});

export default ProfileScreen; 